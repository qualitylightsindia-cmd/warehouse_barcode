import json
import re
import frappe
from frappe import _
from frappe.model.naming import make_autoname
from frappe.utils import flt, nowdate, add_days, getdate, cint, now_datetime
from erpnext.selling.doctype.sales_order.sales_order import make_delivery_note
from erpnext.stock.doctype.pick_list.pick_list import create_delivery_note
from erpnext.selling.doctype.sales_order.sales_order import make_sales_invoice
from erpnext.stock.doctype.delivery_note.delivery_note import make_sales_invoice as dn_make_sales_invoice
from erpnext.stock.doctype.delivery_note.delivery_note import make_sales_return

DEFAULT_SETTINGS = {"enable_dispatch": True, "enable_receipt": True, "enable_adjustment": True, "enable_returns": True, "enable_qty_multiplier": True, "enable_auto_advance": True, "enable_undo_scan": True, "enable_blind_count_default": False, "enable_manager_only_adjustments": False, "enable_courier_awb": True, "enable_whatsapp_share": True, "enable_staff_leaderboard": True, "default_print_size": "A5/A6", "enable_compact_mode": False, "enable_sound": True, "enable_handheld_mode": False, "enable_short_pick": True, "enable_batch_serial": True, "enable_box_weight": True, "enable_manager_approval_queue": True, "enable_credit_note_button": True, "enable_sla_tracking": True, "enable_low_stock_alerts": True, "enable_cod_tracking": True, "assigned_warehouses": "", "enable_high_contrast": False, "enable_duplicate_scan_guard": True, "enable_bin_scan_verify": False, "over_receipt_tolerance_pct": 0, "hide_costs_for_staff": False, "default_receiving_warehouse": "", "lock_receiving_warehouse": True}

def _get_merged_settings():
	raw = frappe.db.get_default("warehouse_barcode_settings")
	saved = {}
	if raw:
		try:
			saved = json.loads(raw) if isinstance(raw, str) else raw
		except Exception:
			saved = {}
	merged = dict(DEFAULT_SETTINGS)
	if isinstance(saved, dict):
		merged.update(saved)
	return merged
	

@frappe.whitelist()
def get_barcode_settings():
	return _get_merged_settings()


@frappe.whitelist()
def save_barcode_settings(settings_json):
	if not (frappe.session.user == "Administrator" or "System Manager" in frappe.get_roles()):
		frappe.throw(_("Only Administrator or System Manager can update settings."), frappe.PermissionError)
	incoming = json.loads(settings_json) if isinstance(settings_json, str) else settings_json
	if not isinstance(incoming, dict):
		frappe.throw(_("Invalid settings payload."))
	merged = _get_merged_settings()
	for key in DEFAULT_SETTINGS:
		if key in incoming:
			merged[key] = incoming[key]
	frappe.db.set_default("warehouse_barcode_settings", json.dumps(merged))
	frappe.db.commit()
	return merged
	
@frappe.whitelist()
def generate_daily_tracking_id():
	prefix = frappe.utils.formatdate(nowdate(), "yy-MM-dd")
	return make_autoname(f"TRK-{prefix}-.###")


@frappe.whitelist()
def toggle_ready_for_delivery(sales_order):
	doc = frappe.get_doc("Sales Order", sales_order)
	if doc.docstatus != 1:
		frappe.throw(_("Sales Order {0} must be submitted first.").format(sales_order))
	current = doc.custom_fulfillment_status or "Pending"
	if current in ("Picking", "Packed", "Dispatched"):
		frappe.throw(_("Cannot toggle Ready for Delivery while order is in {0} status.").format(current))
	new_status = "Pending" if current == "Ready to Deliver" else "Ready to Deliver"
	frappe.db.set_value("Sales Order", sales_order, {"custom_fulfillment_status": new_status, "custom_ready_at": now_datetime() if new_status == "Ready to Deliver" else None})
	return {"sales_order": sales_order, "custom_fulfillment_status": new_status}


@frappe.whitelist()
def mark_ready_to_deliver(sales_order):
	doc = frappe.get_doc("Sales Order", sales_order)
	if doc.docstatus != 1:
		frappe.throw(_("Sales Order {0} must be submitted first.").format(sales_order))
	current = doc.custom_fulfillment_status or "Pending"
	if current in ("Picking", "Packed", "Dispatched"):
		frappe.throw(_("Order {0} is already in {1} status.").format(sales_order, current))
	frappe.db.set_value("Sales Order", sales_order, {"custom_fulfillment_status": "Ready to Deliver", "custom_ready_at": now_datetime()})
	return {"sales_order": sales_order, "custom_fulfillment_status": "Ready to Deliver"}

@frappe.whitelist()
def set_fulfillment_status(sales_order, status):
	allowed = ("Pending", "Ready to Deliver", "Picking", "Packed", "Dispatched", "Delivered")
	if status not in allowed:
		frappe.throw(_("Invalid fulfillment status: {0}").format(status))
	doc = frappe.get_doc("Sales Order", sales_order)
	if doc.docstatus != 1:
		frappe.throw(_("Sales Order {0} must be submitted first.").format(sales_order))
	frappe.db.set_value("Sales Order", sales_order, {**{"custom_fulfillment_status": status}, **({{"Ready to Deliver": "custom_ready_at", "Picking": "custom_picking_at", "Packed": "custom_packed_at", "Dispatched": "custom_dispatched_at", "Delivered": "custom_delivered_at"}[status]: now_datetime()} if status in ("Ready to Deliver", "Picking", "Packed", "Dispatched", "Delivered") else {})})
	return {"sales_order": sales_order, "custom_fulfillment_status": status}


@frappe.whitelist()
def mark_as_delivered(sales_order=None, delivery_note=None, cod_collected=0):
	updated_orders = []
	if sales_order:
		doc = frappe.get_doc("Sales Order", sales_order)
		if doc.docstatus != 1:
			frappe.throw(_("Sales Order {0} must be submitted first.").format(sales_order))
		frappe.db.set_value("Sales Order", sales_order, {"custom_fulfillment_status": "Delivered", "custom_delivered_at": now_datetime()})
		updated_orders.append(sales_order)
	if delivery_note:
		dn = frappe.get_doc("Delivery Note", delivery_note)
		for item in dn.items:
			if item.against_sales_order and item.against_sales_order not in updated_orders:
				frappe.db.set_value("Sales Order", item.against_sales_order, {"custom_fulfillment_status": "Delivered", "custom_delivered_at": now_datetime()})
				updated_orders.append(item.against_sales_order)
	(frappe.db.set_value("Delivery Note", delivery_note, "custom_cod_collected", flt(cod_collected)) if (delivery_note and flt(cod_collected) > 0 and frappe.db.has_column("Delivery Note", "custom_cod_collected")) else None); (frappe.db.set_value("Sales Order", sales_order, "custom_cod_collected", flt(cod_collected)) if (sales_order and flt(cod_collected) > 0 and frappe.db.has_column("Sales Order", "custom_cod_collected")) else None); return {"updated_orders": updated_orders, "custom_fulfillment_status": "Delivered", "cod_collected": flt(cod_collected)}
	

@frappe.whitelist()
def get_ready_orders():
	return frappe.get_all(
		"Sales Order",
		filters={
			"docstatus": 1,
			"custom_fulfillment_status": "Ready to Deliver",
			"status": ["not in", ["Completed", "Closed", "Cancelled"]],
		},
		fields=["name", "customer", "customer_name", "transaction_date", "delivery_date", "grand_total", "total_qty"],
		order_by="transaction_date asc, creation asc",
	)


@frappe.whitelist()
def create_wave_pick_list(sales_orders_json):
	sales_orders = json.loads(sales_orders_json) if isinstance(sales_orders_json, str) else sales_orders_json
	if not sales_orders:
		frappe.throw(_("Select at least one Sales Order."))

	from erpnext.selling.doctype.sales_order.sales_order import create_pick_list

	master_pl = frappe.new_doc("Pick List")
	master_pl.purpose = "Delivery"
	master_pl.company = frappe.defaults.get_user_default("Company") or frappe.db.get_single_value("Global Defaults", "default_company")

	warehouse_zones = {}; warehouse_zone_orders = {}
	for so_name in sales_orders:
		so_doc = frappe.get_doc("Sales Order", so_name)
		if so_doc.docstatus != 1:
			frappe.throw(_("Sales Order {0} must be submitted.").format(so_name))
		if (so_doc.custom_fulfillment_status or "Pending") != "Ready to Deliver":
			frappe.throw(_("Sales Order {0} must have Ready for Delivery turned ON before picking.").format(so_name))

		pl = create_pick_list(so_name)
		if not master_pl.company and pl.company:
			master_pl.company = pl.company
		for loc in pl.locations:
			wh = loc.warehouse
			if wh and wh not in warehouse_zones:
				wh_info = frappe.db.get_value("Warehouse", wh, ["custom_zone", "custom_zone_order"], as_dict=True) or {}; warehouse_zones[wh] = wh_info.get("custom_zone") or "ZZZ"; warehouse_zone_orders[wh] = cint(wh_info.get("custom_zone_order")) if wh_info.get("custom_zone_order") not in (None, "") else 9999
			loc.custom_zone = warehouse_zones.get(wh, "ZZZ")
			master_pl.append("locations", loc.as_dict())

	if not master_pl.locations:
		frappe.throw(_("No pickable items found for the selected Sales Orders."))

	master_pl.locations.sort(key=lambda x: (warehouse_zone_orders.get(x.warehouse, 9999), x.custom_zone or "ZZZ", x.warehouse or "", x.item_code or ""))
	for idx, loc in enumerate(master_pl.locations, start=1):
		loc.idx = idx

	master_pl.insert(ignore_permissions=True)

	for so_name in sales_orders:
		frappe.db.set_value("Sales Order", so_name, {"custom_fulfillment_status": "Picking", "custom_picking_at": now_datetime()})

	return master_pl.name


@frappe.whitelist()
def get_pick_lists_by_status(status="active", search=""):
	docstatus = 0 if status == "active" else 1
	filters = {"docstatus": docstatus}
	or_filters = None
	if search:
		search = search.strip()
		matching_pl_names = frappe.db.sql_list(
			"""
			SELECT DISTINCT pli.parent
			FROM `tabPick List Item` pli
			LEFT JOIN `tabSales Order` so ON so.name = pli.sales_order
			WHERE pli.parent LIKE %(q)s
			   OR pli.sales_order LIKE %(q)s
			   OR so.customer_name LIKE %(q)s
			""",
			{"q": f"%{search}%"},
		)
		if matching_pl_names:
			filters["name"] = ["in", matching_pl_names]
		else:
			filters["name"] = ["like", f"%{search}%"]

	pls = frappe.get_all(
		"Pick List",
		filters=filters,
		fields=["name", "creation", "modified", "owner", "docstatus", "company"],
		order_by="creation desc",
		limit_page_length=50,
	)

	result = []
	for pl in pls:
		items = frappe.get_all(
			"Pick List Item",
			filters={"parent": pl.name},
			fields=["item_code", "item_name", "qty", "picked_qty", "warehouse", "sales_order", "custom_zone"],
			order_by="idx asc",
		)
		orders_map = {}
		for it in items:
			so = it.sales_order or "DIRECT"
			if so not in orders_map:
				orders_map[so] = {
					"sales_order": so,
					"customer_name": frappe.db.get_value("Sales Order", so, "customer_name") if so != "DIRECT" else "Direct Pick",
					"items": [],
					"packed": False,
					"delivery_note": None,
				}
			it["zone"] = it.get("custom_zone") or "ZZZ"
			it["image"] = frappe.db.get_value("Item", it.item_code, "image") or ""
			orders_map[so]["items"].append(it)

		for so, odata in orders_map.items():
			if so != "DIRECT":
				dn_list = frappe.get_all(
					"Delivery Note Item",
					filters={"against_sales_order": so, "docstatus": 1},
					pluck="parent",
				)
				if dn_list:
					dn_name = frappe.db.get_value(
						"Delivery Note",
						{"name": ["in", dn_list], "custom_pick_list": pl.name, "docstatus": 1},
						"name",
					)
					if dn_name:
						odata["packed"] = True
						odata["delivery_note"] = dn_name

		result.append({
			"name": pl.name,
			"creation": str(pl.creation),
			"docstatus": pl.docstatus,
			"orders": list(orders_map.values()),
			"total_items": sum(flt(i.qty) for i in items),
			"orders_count": len(orders_map),
			"total_qty": sum(flt(i.qty) for i in items),
			"packed_count": sum(1 for o in orders_map.values() if o["packed"]),
			"created_by": pl.owner,
			"completed_on": str(pl.modified) if pl.docstatus == 1 else "",
		})

	return result


@frappe.whitelist()
def resolve_barcode(barcode):
	barcode = (barcode or "").strip()
	if not barcode:
		frappe.throw(_("Empty barcode."))

	if frappe.db.exists("Pick List", barcode):
		return {"type": "Pick List", "name": barcode}

	item_code = frappe.db.get_value("Item Barcode", {"barcode": barcode}, "parent")
	if item_code:
		return {"type": "Item", "item": {"name": item_code, "item_code": item_code}}

	if frappe.db.exists("Item", barcode):
		return {"type": "Item", "item": {"name": barcode, "item_code": barcode}}

	batch_item = frappe.db.get_value("Batch", barcode, "item")
	if batch_item:
		return {"type": "Item", "item": {"name": batch_item, "item_code": batch_item}, "batch_no": barcode}

	serial_item = frappe.db.get_value("Serial No", barcode, "item_code")
	if serial_item:
		return {"type": "Item", "item": {"name": serial_item, "item_code": serial_item}, "serial_no": barcode}
	if frappe.db.exists("Purchase Order", barcode):
		return {"type": "Purchase Order", "name": barcode}

	if frappe.db.exists("Warehouse", barcode):
		return {"type": "Warehouse", "name": barcode}

	if frappe.db.exists("Sales Order", barcode):
		return {"type": "Sales Order", "name": barcode}

	if frappe.db.exists("Delivery Note", barcode):
		return {"type": "Delivery Note", "name": barcode}

	dn_name = frappe.db.get_value("Delivery Note", {"custom_tracking_id": barcode}, "name")
	if dn_name:
		so_name = frappe.db.get_value("Delivery Note Item", {"parent": dn_name, "against_sales_order": ["is", "set"]}, "against_sales_order")
		return {"type": "Tracking", "delivery_note": dn_name, "sales_order": so_name or ""}
		
	frappe.throw(_("Unrecognized barcode or Pick List ID: {0}").format(barcode))


@frappe.whitelist()
def get_pick_list_pack_state(pick_list_name):
	pl = frappe.get_doc("Pick List", pick_list_name)
	orders_map = {}

	for loc in pl.locations:
		so = loc.sales_order or "DIRECT"
		if so not in orders_map:
			customer_name = frappe.db.get_value("Sales Order", so, "customer_name") if so != "DIRECT" else "Direct"
			packed = False
			dn_name = None
			tracking_id = None
			delivery_mode = "In-House Delivery"
			delivery_man = ""

			if so != "DIRECT":
				dn_list = frappe.get_all(
					"Delivery Note Item",
					filters={"against_sales_order": so, "docstatus": 1},
					pluck="parent",
				)
				if dn_list:
					dn = frappe.db.get_value(
						"Delivery Note",
						{"name": ["in", dn_list], "custom_pick_list": pl.name, "docstatus": 1},
						["name", "custom_tracking_id", "custom_delivery_mode", "custom_delivery_man"],
						as_dict=True,
					)
					if dn:
						packed = True
						dn_name = dn.name
						tracking_id = dn.custom_tracking_id
						delivery_mode = dn.custom_delivery_mode or "In-House Delivery"
						delivery_man = dn.custom_delivery_man or ""

			orders_map[so] = {
				"sales_order": so,
				"customer_name": customer_name,
				"packed": packed,
				"delivery_note": dn_name,
				"tracking_id": tracking_id,
				"delivery_mode": delivery_mode,
				"delivery_man": delivery_man,
				"items": [],
			}

		orders_map[so]["items"].append({
			"item_code": loc.item_code,
			"image": frappe.db.get_value("Item", loc.item_code, "image") or "",
			"item_name": loc.item_name,
			"warehouse": loc.warehouse,
			"required_qty": flt(loc.qty),
			"scanned_qty": flt(loc.qty) if orders_map[so]["packed"] else 0,
		})

	orders = list(orders_map.values())
	all_packed = bool(orders) and all(o["packed"] for o in orders)
	return {
		"pick_list": pl.name,
		"docstatus": pl.docstatus,
		"orders": orders,
		"all_packed": all_packed,
	}


def _sync_series_past_existing(doctype, naming_series):
	if not naming_series:
		return
	prefix = make_autoname(naming_series, doc=None, ignore_validate=True)
	match = re.match(r"^(.*?)(\d+)$", prefix or "")
	if not match:
		return
	static_prefix = match.group(1)
	series_key = re.sub(r"\.#+$", "", naming_series)
	existing = frappe.db.sql(
		f"SELECT name FROM `tab{doctype}` WHERE name LIKE %s ORDER BY name DESC LIMIT 1",
		(f"{static_prefix}%",),
	)
	if existing:
		m2 = re.search(r"(\d+)$", existing[0][0])
		if m2:
			max_num = int(m2.group(1))
			current = frappe.db.sql("SELECT current FROM `tabSeries` WHERE name=%s", (series_key,))
			if not current:
				frappe.db.sql("INSERT INTO `tabSeries` (name, current) VALUES (%s, %s)", (series_key, max_num))
			elif int(current[0][0] or 0) < max_num:
				frappe.db.sql("UPDATE `tabSeries` SET current=%s WHERE name=%s", (max_num, series_key))


@frappe.whitelist()
def finalize_packed_order(pick_list_name, sales_order, scanned_items_json, allow_partial=0, short_reason="", box_count=1, total_weight=0):
	scanned_items = json.loads(scanned_items_json) if isinstance(scanned_items_json, str) else scanned_items_json
	pl = frappe.get_doc("Pick List", pick_list_name)

	if sales_order != "DIRECT":
		so_status = frappe.db.get_value("Sales Order", sales_order, "custom_fulfillment_status") or "Pending"
		if so_status == "Pending":
			frappe.throw(_("Sales Order {0} does not have Ready for Delivery turned ON.").format(sales_order))

		existing_dn_list = frappe.get_all(
			"Delivery Note Item",
			filters={"against_sales_order": sales_order, "docstatus": 1},
			pluck="parent",
		)
		if existing_dn_list:
			existing_dn = frappe.db.get_value(
				"Delivery Note",
				{"name": ["in", existing_dn_list], "custom_pick_list": pick_list_name, "docstatus": 1},
				["name", "custom_tracking_id"],
				as_dict=True,
			)
			if existing_dn:
				state = get_pick_list_pack_state(pick_list_name)
				return {
					"delivery_note": existing_dn.name,
					"tracking_id": existing_dn.custom_tracking_id,
					"all_packed": state["all_packed"],
				}

	required_map = {}
	for row in pl.locations:
		if (row.sales_order or "DIRECT") == sales_order:
			required_map[row.item_code] = required_map.get(row.item_code, 0) + flt(row.qty)
			row.picked_qty = flt(row.qty)

	scanned_map = {}
	for si in scanned_items:
		scanned_map[si["item_code"]] = scanned_map.get(si["item_code"], 0) + flt(si.get("scanned_qty", 0))

	for item_code, req_qty in required_map.items():
		if (not cint(allow_partial) and flt(scanned_map.get(item_code, 0)) != flt(req_qty)) or (cint(allow_partial) and flt(scanned_map.get(item_code, 0)) > flt(req_qty)):
			frappe.throw(_("Scan Verification Failed for {0}: Scanned {1} of {2} required.").format(
				item_code, scanned_map.get(item_code, 0), req_qty
			))

	if pl.docstatus == 0:
		pl.save(ignore_permissions=True)

	dn = create_delivery_note(pick_list_name)
	if sales_order != "DIRECT":
		dn.items = [d for d in dn.items if d.against_sales_order == sales_order]; dn.items = [setattr(d, "qty", min(flt(d.qty), flt(scanned_map.get(d.item_code, 0)))) or d for d in dn.items if flt(scanned_map.get(d.item_code, 0)) > 0] if cint(allow_partial) else dn.items
	if not dn.items:
		frappe.throw(_("No deliverable items found for Sales Order {0} in Pick List {1}.").format(sales_order, pick_list_name))

	for idx, d in enumerate(dn.items, start=1):
		d.idx = idx

	tracking_id = generate_daily_tracking_id()
	dn.name = None
	dn.custom_tracking_id = tracking_id
	dn.custom_pick_list = pick_list_name
	dn.custom_packed_by = frappe.utils.get_fullname(frappe.session.user); dn.custom_box_count = cint(box_count) or 1; dn.custom_total_weight = flt(total_weight); dn.custom_short_pick_reason = short_reason if (cint(allow_partial) and short_reason) else ""

	try:
		dn.insert(ignore_permissions=True)
	except frappe.DuplicateEntryError:
		_sync_series_past_existing("Delivery Note", dn.naming_series)
		dn.name = None
		dn.insert(ignore_permissions=True)

	dn.submit()

	if sales_order != "DIRECT":
		frappe.db.set_value("Sales Order", sales_order, {"custom_fulfillment_status": "Packed", "custom_packed_at": now_datetime()})

	state = get_pick_list_pack_state(pick_list_name)
	if state["all_packed"]:
		pl = frappe.get_doc("Pick List", pick_list_name)
		if pl.docstatus == 0:
			pl.submit()

	return {
		"delivery_note": dn.name,
		"tracking_id": tracking_id,
		"all_packed": state["all_packed"],
	}


@frappe.whitelist()
def assign_delivery_handover(delivery_note_name, delivery_mode, delivery_man="", courier_name="", awb_no=""):
	dn = frappe.get_doc("Delivery Note", delivery_note_name)
	target_status = "Delivered" if delivery_mode == "Direct Customer Handover" else "Dispatched"
	frappe.db.set_value("Delivery Note", delivery_note_name, {
		"custom_delivery_mode": delivery_mode,
		"custom_delivery_man": delivery_man,
		"custom_courier_name": courier_name,
		"custom_awb_no": awb_no,
		**({"custom_packed_by": frappe.utils.get_fullname(frappe.session.user)} if not dn.get("custom_packed_by") else {}),
	})
	for item in dn.items:
		if item.against_sales_order:
			frappe.db.set_value("Sales Order", item.against_sales_order, {"custom_fulfillment_status": target_status, ("custom_delivered_at" if target_status == "Delivered" else "custom_dispatched_at"): now_datetime()})
	return {"delivery_note": delivery_note_name, "delivery_mode": delivery_mode, "fulfillment_status": target_status}


@frappe.whitelist()
def create_and_get_invoice(delivery_note_name):
	existing = frappe.db.get_value(
		"Sales Invoice Item",
		{"delivery_note": delivery_note_name, "docstatus": 1},
		"parent",
	)
	if existing:
		return existing
	si = dn_make_sales_invoice(delivery_note_name)
	si.insert(ignore_permissions=True)
	si.submit()
	return si.name


@frappe.whitelist()
def get_insights_summary(date_range="today", from_date="", to_date=""):
	today = getdate(nowdate())
	if date_range == "today":
		start_date, end_date = today, today
	elif date_range == "yesterday":
		start_date, end_date = add_days(today, -1), add_days(today, -1)	
	elif date_range == "week":
		start_date, end_date = add_days(today, -7), today
	elif date_range == "month":
		start_date, end_date = add_days(today, -30), today
	elif date_range == "custom" and from_date and to_date:
		start_date, end_date = getdate(from_date), getdate(to_date)
	else:
		start_date, end_date = add_days(today, -3650), today
	so_date_filter = {"transaction_date": ["between", [start_date, end_date]]} if date_range != "all" else {}
	
	to_pick = frappe.db.count("Sales Order", {"docstatus": 1, "custom_fulfillment_status": "Ready to Deliver", **so_date_filter})
	picking = frappe.db.count("Sales Order", {"docstatus": 1, "custom_fulfillment_status": "Picking", **so_date_filter})
	packed = frappe.db.count("Sales Order", {"docstatus": 1, "custom_fulfillment_status": "Packed", **so_date_filter})
	dispatched = frappe.db.count("Sales Order", {"docstatus": 1, "custom_fulfillment_status": "Dispatched", **so_date_filter})
	delivered = frappe.db.count("Sales Order", {"docstatus": 1, "custom_fulfillment_status": "Delivered", **so_date_filter})
	completed_picklists = frappe.db.count("Pick List", {"docstatus": 1})

	recent_dispatches = frappe.get_all(
		"Delivery Note",
		filters={
			"docstatus": 1,
			"posting_date": ["between", [start_date, end_date]],
			"custom_pick_list": ["is", "set"],
		},
		fields=["name", "customer_name", "posting_date", "custom_tracking_id", "custom_delivery_mode", "custom_delivery_man", "custom_packed_by", "grand_total", "total_qty"],
		order_by="creation desc",
		limit_page_length=25,
	)
	staff_map = {}
	for row in recent_dispatches:
		dn_items = frappe.get_all(
			"Delivery Note Item",
			filters={"parent": row.name},
			fields=["against_sales_order", "qty"],
		)
		row["sales_order"] = next((i.against_sales_order for i in dn_items if i.against_sales_order), "")
		row["total_qty"] = sum(flt(i.qty) for i in dn_items) if dn_items else row.total_qty
		staff = row.get("custom_packed_by") or "Administrator"
		staff_map[staff] = staff_map.get(staff, 0) + 1	
		row["fulfillment_status"] = (frappe.db.get_value("Sales Order", row["sales_order"], "custom_fulfillment_status") or "Packed") if row["sales_order"] else "Packed"
	packed_sos = frappe.get_all("Sales Order", filters={"docstatus": 1, "custom_picking_at": ["is", "set"], "custom_packed_at": ["is", "set"]}, fields=["custom_picking_at", "custom_packed_at"], order_by="modified desc", limit_page_length=50)
	pack_mins = [frappe.utils.time_diff_in_seconds(s.custom_packed_at, s.custom_picking_at) / 60.0 for s in packed_sos if s.custom_packed_at and s.custom_picking_at]
	pack_mins = [m for m in pack_mins if m >= 0]
	avg_pack_mins = round(sum(pack_mins) / len(pack_mins), 1) if pack_mins else 0
	sla_cutoff = frappe.utils.add_to_date(frappe.utils.now_datetime(), hours=-4)
	sla_breaches = frappe.db.count("Sales Order", {"docstatus": 1, "custom_fulfillment_status": ["in", ["Ready to Deliver", "Picking"]], "creation": ["<", sla_cutoff]})
	low_stock_count = len(get_low_stock_alerts())
	return {
		"to_pick": to_pick,
		"picking": picking,
		"packed": packed,
		"dispatched": dispatched,
		"delivered": delivered,
		"completed_picklists": completed_picklists,
		"recent_dispatches": recent_dispatches,
		"staff_leaderboard": sorted([{"staff": k, "count": v} for k, v in staff_map.items()], key=lambda x: x["count"], reverse=True),
		"avg_pack_mins": avg_pack_mins,
		"sla_breaches": sla_breaches,
		"low_stock_count": low_stock_count,
	}


@frappe.whitelist()
def get_home_counts():
	ready_to_pick = frappe.db.count(
		"Sales Order",
		{
			"docstatus": 1,
			"custom_fulfillment_status": "Ready to Deliver",
			"status": ["not in", ["Completed", "Closed", "Cancelled"]],
		},
	)
	active_picklists = frappe.db.count("Pick List", {"docstatus": 0})
	pending_pos = frappe.db.count(
		"Purchase Order",
		{
			"docstatus": 1,
			"status": ["in", ["To Receive and Bill", "To Receive"]],
		},
	)
	warehouses_count = frappe.db.count("Warehouse", {"is_group": 0, "disabled": 0})
	return {
		"ready_to_pick": ready_to_pick,
		"active_picklists": active_picklists,
		"pending_pos": pending_pos,
		"warehouses_count": warehouses_count,
	}


@frappe.whitelist()
def get_pending_purchase_orders(search=""):
	filters = {
		"docstatus": 1,
		"status": ["in", ["To Receive and Bill", "To Receive"]],
	}
	or_filters = None
	if search:
		search = search.strip()
		if search:
			or_filters = [
				["Purchase Order", "name", "like", f"%{search}%"],
				["Purchase Order", "supplier_name", "like", f"%{search}%"],
				["Purchase Order", "supplier", "like", f"%{search}%"],
			]

	pos = frappe.get_all(
		"Purchase Order",
		filters=filters,
		or_filters=or_filters,
		fields=["name", "supplier", "supplier_name", "transaction_date", "schedule_date", "status", "company"],
		order_by="transaction_date desc, modified desc",
		limit_page_length=50,
	)

	for po in pos:
		po_items = frappe.get_all(
			"Purchase Order Item",
			filters={"parent": po.name},
			fields=["name as po_detail", "item_code", "item_name", "qty", "received_qty", "warehouse", "uom"],
			order_by="idx asc",
		)
		for item in po_items:
			item["pending_qty"] = max(0, flt(item.qty) - flt(item.received_qty))
			item["image"] = frappe.db.get_value("Item", item.item_code, "image") or ""
		po["items"] = po_items

	return pos


@frappe.whitelist()
def create_purchase_receipt_from_scan(po_name, items_json, target_warehouse="", supplier_invoice_no="", supplier_invoice_date="", hold_for_qc=0):
	from erpnext.buying.doctype.purchase_order.purchase_order import make_purchase_receipt

	items = json.loads(items_json) if isinstance(items_json, str) else items_json
	qty_by_detail = {}
	qty_by_item = {}
	for row in items or []:
		qty = flt(row.get("qty") or row.get("received_qty") or row.get("scanned_qty") or 0)
		if row.get("po_detail"):
			qty_by_detail[row["po_detail"]] = qty_by_detail.get(row["po_detail"], 0) + qty
		elif row.get("item_code"):
			qty_by_item[row["item_code"]] = qty_by_item.get(row["item_code"], 0) + qty

	pr = make_purchase_receipt(po_name)
	tol = flt(_get_merged_settings().get("over_receipt_tolerance_pct") or 0)
	for d in pr.items:
		pending_qty = flt(d.qty)
		if d.purchase_order_item in qty_by_detail:
			scanned_qty = qty_by_detail[d.purchase_order_item]
		elif d.item_code in qty_by_item:
			scanned_qty = qty_by_item.pop(d.item_code, 0)
		else:
			scanned_qty = 0

		if scanned_qty > pending_qty * (1 + tol / 100):
			frappe.throw(
				_("Scanned quantity ({0}) exceeds pending quantity ({1}) for item {2}.").format(
					scanned_qty, pending_qty, d.item_code
				)
			)

		d.qty = scanned_qty
		if target_warehouse:
			d.warehouse = target_warehouse

	pr.items = [d for d in pr.items if flt(d.qty) > 0]
	total_received = sum(flt(d.qty) for d in pr.items)
	if total_received <= 0:
		frappe.throw(_("Total received quantity must be greater than 0."))

	pr.custom_handled_by = frappe.utils.get_fullname(frappe.session.user)
	if supplier_invoice_no:
		pr.supplier_delivery_note = supplier_invoice_no
		pr.insert()
	if int(hold_for_qc or 0):
		pr.add_comment("Comment", "QC Hold")
	else:
		pr.submit()
	return {"purchase_receipt": pr.name, "docstatus": pr.docstatus, "handled_by": pr.custom_handled_by}


@frappe.whitelist()
def create_putaway_transfer(source_warehouse, target_warehouse, items_json):
	if not source_warehouse or not target_warehouse:
		frappe.throw(_("Source and Target Warehouse are required."))
	if source_warehouse == target_warehouse:
		frappe.throw(_("Source and Target Warehouse cannot be the same."))

	items = json.loads(items_json) if isinstance(items_json, str) else items_json
	if not items:
		frappe.throw(_("At least one item is required for put-away transfer."))

	company = (
		frappe.db.get_value("Warehouse", source_warehouse, "company")
		or frappe.defaults.get_user_default("Company")
		or frappe.db.get_single_value("Global Defaults", "default_company")
	)

	se = frappe.new_doc("Stock Entry")
	se.purpose = "Material Transfer"
	se.stock_entry_type = "Material Transfer"
	se.company = company
	se.custom_handled_by = frappe.utils.get_fullname(frappe.session.user)

	for row in items:
		qty = flt(row.get("qty"))
		if qty <= 0:
			continue
		se.append(
			"items",
			{
				"item_code": row.get("item_code"),
				"qty": qty,
				"s_warehouse": source_warehouse,
				"t_warehouse": target_warehouse,
			},
		)

	if not se.items:
		frappe.throw(_("At least one item with quantity > 0 is required."))

	se.insert()
	se.submit()
	return {"stock_entry": se.name, "handled_by": se.custom_handled_by}


@frappe.whitelist()
def get_warehouses_and_zones():
	return frappe.get_all(
		"Warehouse",
		filters={"is_group": 0, "disabled": 0},
		fields=["name", "warehouse_name", "custom_zone", "company"],
		order_by="custom_zone asc, name asc",
	)


@frappe.whitelist()
def get_bin_stock(warehouse, item_code=""):
	filters = {"warehouse": warehouse}
	if item_code:
		filters["item_code"] = item_code
	else:
		filters["actual_qty"] = [">", 0]

	bins = frappe.get_all(
		"Bin",
		filters=filters,
		fields=["item_code", "warehouse", "actual_qty", "reserved_qty", "projected_qty", "stock_uom"],
		order_by="item_code asc",
	)

	if bins:
		item_codes = list({b.item_code for b in bins})
		item_details = {
			d.name: d
			for d in frappe.get_all(
				"Item",
				filters={"name": ["in", item_codes]},
				fields=["name", "item_name", "stock_uom"],
			)
		}
		for b in bins:
			info = item_details.get(b.item_code, {})
			b["item_name"] = info.get("item_name") or b.item_code
			b["stock_uom"] = b.get("stock_uom") or info.get("stock_uom") or ""

	return bins


@frappe.whitelist()
def create_bin_transfer(source_warehouse, target_warehouse, items_json):
	if not source_warehouse or not target_warehouse:
		frappe.throw(_("Source and Target Warehouse are required."))
	if source_warehouse == target_warehouse:
		frappe.throw(_("Source and Target Warehouse cannot be the same."))

	items = json.loads(items_json) if isinstance(items_json, str) else items_json
	if not items:
		frappe.throw(_("At least one item is required for bin transfer."))

	company = (
		frappe.db.get_value("Warehouse", source_warehouse, "company")
		or frappe.defaults.get_user_default("Company")
		or frappe.db.get_single_value("Global Defaults", "default_company")
	)

	se = frappe.new_doc("Stock Entry")
	se.purpose = "Material Transfer"
	se.stock_entry_type = "Material Transfer"
	se.company = company
	se.custom_handled_by = frappe.utils.get_fullname(frappe.session.user)

	for row in items:
		qty = flt(row.get("qty"))
		if qty <= 0:
			continue
		se.append(
			"items",
			{
				"item_code": row.get("item_code"),
				"qty": qty,
				"s_warehouse": source_warehouse,
				"t_warehouse": target_warehouse,
			},
		)

	if not se.items:
		frappe.throw(_("At least one item with quantity > 0 is required."))

	se.insert()
	se.submit()
	return {"stock_entry": se.name}


@frappe.whitelist()
def create_damage_writeoff(warehouse, items_json, reason="Damaged / Scrap"):
	if _get_merged_settings().get("enable_manager_only_adjustments"):
		roles = frappe.get_roles()
		if "Stock Manager" not in roles and "System Manager" not in roles and frappe.session.user != "Administrator":
			frappe.throw(_("Only Stock Manager or Administrator can submit adjustments directly. Use Save Draft for Approval."), frappe.PermissionError)
	if not warehouse:
		frappe.throw(_("Warehouse is required."))

	items = json.loads(items_json) if isinstance(items_json, str) else items_json
	if not items:
		frappe.throw(_("At least one item is required for damage write-off."))

	company = (
		frappe.db.get_value("Warehouse", warehouse, "company")
		or frappe.defaults.get_user_default("Company")
		or frappe.db.get_single_value("Global Defaults", "default_company")
	)

	se = frappe.new_doc("Stock Entry")
	se.purpose = "Material Issue"
	se.stock_entry_type = "Material Issue"
	se.company = company
	se.remarks = reason
	se.custom_handled_by = frappe.utils.get_fullname(frappe.session.user)

	for row in items:
		qty = flt(row.get("qty"))
		if qty <= 0:
			continue
		se.append(
			"items",
			{
				"item_code": row.get("item_code"),
				"qty": qty,
				"s_warehouse": warehouse,
			},
		)

	if not se.items:
		frappe.throw(_("At least one item with quantity > 0 is required."))

	se.insert()
	se.submit()
	return {"stock_entry": se.name}


@frappe.whitelist()
def submit_stock_reconciliation(warehouse, items_json, submit_mode="submit"):
	if submit_mode == "submit" and _get_merged_settings().get("enable_manager_only_adjustments"):
		roles = frappe.get_roles()
		if "Stock Manager" not in roles and "System Manager" not in roles and frappe.session.user != "Administrator":
			frappe.throw(_("Only Stock Manager or Administrator can submit adjustments directly. Use Save Draft for Approval."), frappe.PermissionError)
	if not warehouse:
		frappe.throw(_("Warehouse is required."))

	items = json.loads(items_json) if isinstance(items_json, str) else items_json
	if not items:
		frappe.throw(_("At least one item is required for stock reconciliation."))

	company = (
		frappe.db.get_value("Warehouse", warehouse, "company")
		or frappe.defaults.get_user_default("Company")
		or frappe.db.get_single_value("Global Defaults", "default_company")
	)

	sr = frappe.new_doc("Stock Reconciliation")
	sr.purpose = "Stock Reconciliation"
	sr.company = company
	sr.custom_handled_by = frappe.utils.get_fullname(frappe.session.user)

	for row in items:
		counted_qty = row.get("counted_qty") if "counted_qty" in row else row.get("qty")
		sr.append(
			"items",
			{
				"item_code": row.get("item_code"),
				"warehouse": row.get("warehouse") or warehouse,
				"qty": flt(counted_qty),
			},
		)

	sr.insert()
	if submit_mode == "submit":
		sr.submit()

	return {
		"stock_reconciliation": sr.name,
		"docstatus": sr.docstatus,
		"items_count": len(sr.items),
	}

@frappe.whitelist()
def get_sales_order_details(sales_order):
	so = frappe.get_doc("Sales Order", sales_order)
	items = []
	for row in so.items:
		sku = frappe.db.get_value("Item Barcode", {"parent": row.item_code}, "barcode") or "-"
		items.append({
			"item_code": row.item_code,
			"item_name": row.item_name,
			"sku": sku,
			"qty": flt(row.qty),
			"picked_qty": flt(row.picked_qty),
			"image": frappe.db.get_value("Item", row.item_code, "image") or "",
			"delivered_qty": flt(row.delivered_qty),
			"uom": row.uom,
			"warehouse": row.warehouse,
			"rate": flt(row.rate),
			"amount": flt(row.amount),
		})

	pl_names = frappe.get_all(
		"Pick List Item",
		filters={"sales_order": sales_order, "docstatus": ["!=", 2]},
		distinct=True,
		pluck="parent",
	)
	pick_lists = []
	if pl_names:
		pick_lists = frappe.get_all(
			"Pick List",
			filters={"name": ["in", pl_names]},
			fields=["name", "docstatus", "creation"],
			order_by="creation desc",
		)

	dn_names = frappe.get_all(
		"Delivery Note Item",
		filters={"against_sales_order": sales_order, "docstatus": 1},
		distinct=True,
		pluck="parent",
	)
	delivery_notes = []
	if dn_names:
		delivery_notes = frappe.get_all(
			"Delivery Note",
			filters={"name": ["in", dn_names]},
			fields=["name", "posting_date", "custom_tracking_id", "custom_delivery_mode", "custom_delivery_man", "custom_packed_by", "grand_total"],
			order_by="creation desc",
		)

	si_names = set(
		frappe.get_all(
			"Sales Invoice Item",
			filters={"sales_order": sales_order, "docstatus": 1},
			distinct=True,
			pluck="parent",
		)
	)
	if dn_names:
		si_from_dn = frappe.get_all(
			"Sales Invoice Item",
			filters={"delivery_note": ["in", dn_names], "docstatus": 1},
			distinct=True,
			pluck="parent",
		)
		si_names.update(si_from_dn)

	sales_invoices = []
	if si_names:
		sales_invoices = frappe.get_all(
			"Sales Invoice",
			filters={"name": ["in", list(si_names)]},
			fields=["name", "posting_date", "grand_total", "outstanding_amount", "status"],
			order_by="creation desc",
		)

	return {
		"sales_order": {
			"name": so.name,
			"customer": so.customer,
			"customer_name": so.customer_name,
			"transaction_date": str(so.transaction_date),
			"delivery_date": str(so.delivery_date) if so.delivery_date else "",
			"status": so.status,
			"fulfillment_status": so.custom_fulfillment_status or "Pending",
			"grand_total": flt(so.grand_total),
			"per_picked": flt(so.per_picked),
			"per_delivered": flt(so.per_delivered),
			"per_billed": flt(so.per_billed),
		},
		"items": items,
		"pick_lists": pick_lists,
		"delivery_notes": delivery_notes,
		"sales_invoices": sales_invoices,
	}


@frappe.whitelist()
def get_returnable_delivery_note(code):
	code = (code or "").strip()
	if not code:
		frappe.throw(_("Please scan or enter a Delivery Note, Tracking ID, or Sales Order."))

	dn_name = None
	if frappe.db.exists("Delivery Note", code):
		dn_name = code
	else:
		dn_name = frappe.db.get_value("Delivery Note", {"custom_tracking_id": code, "docstatus": 1, "is_return": 0}, "name")
		if not dn_name and frappe.db.exists("Sales Order", code):
			dn_name = frappe.db.get_value("Delivery Note Item", {"against_sales_order": code, "docstatus": 1}, "parent")

	if not dn_name:
		frappe.throw(_("No submitted Delivery Note found for: {0}").format(code))

	dn = frappe.get_doc("Delivery Note", dn_name)
	if dn.docstatus != 1:
		frappe.throw(_("Delivery Note {0} is not submitted.").format(dn.name))
	if dn.is_return:
		frappe.throw(_("Delivery Note {0} is already a return.").format(dn.name))

	returned_map = {}
	return_dns = frappe.get_all("Delivery Note", filters={"return_against": dn.name, "docstatus": 1, "is_return": 1}, pluck="name")
	if return_dns:
		ret_items = frappe.get_all("Delivery Note Item", filters={"parent": ["in", return_dns]}, fields=["item_code", "qty"])
		for ri in ret_items:
			returned_map[ri.item_code] = returned_map.get(ri.item_code, 0) + abs(flt(ri.qty))

	items = []
	for item in dn.items:
		already_returned = flt(returned_map.get(item.item_code, 0))
		returnable_qty = max(0, flt(item.qty) - already_returned)
		items.append({
			"name": item.name,
			"item_code": item.item_code,
			"item_name": item.item_name,
			"qty": flt(item.qty),
			"returned_qty": already_returned,
			"returnable_qty": returnable_qty,
			"image": frappe.db.get_value("Item", item.item_code, "image") or "",
			"uom": item.uom,
			"warehouse": item.warehouse,
			"rate": flt(item.rate),
		})

	return {
		"name": dn.name,
		"customer": dn.customer,
		"customer_name": dn.customer_name,
		"posting_date": str(dn.posting_date),
		"tracking_id": dn.get("custom_tracking_id") or "",
		"items": items,
	}
	


@frappe.whitelist()
def create_sales_return(delivery_note_name, items_json, target_warehouse="", return_condition="Good - Restock"):
	req_items = json.loads(items_json) if isinstance(items_json, str) else items_json
	if not req_items:
		frappe.throw(_("Please select at least one item to return."))

	qty_map = {}
	for row in req_items:
		item_code = row.get("item_code")
		r_qty = flt(row.get("qty") or row.get("return_qty") or 0)
		if item_code and r_qty > 0:
			qty_map[item_code] = qty_map.get(item_code, 0) + r_qty

	if not qty_map:
		frappe.throw(_("Return quantities must be greater than zero."))

	return_dn = make_sales_return(delivery_note_name)
	kept_items = []
	for item in return_dn.items:
		if item.item_code in qty_map and qty_map[item.item_code] > 0:
			take_qty = min(abs(flt(item.qty)), qty_map[item.item_code])
			item.qty = -abs(take_qty)
			qty_map[item.item_code] -= take_qty
			if target_warehouse:
				item.warehouse = target_warehouse
			kept_items.append(item)

	if not kept_items:
		frappe.throw(_("No matching returnable items found on Delivery Note {0}.").format(delivery_note_name))

	return_dn.items = kept_items
	return_dn.custom_return_condition = return_condition; return_dn.insert(ignore_permissions=True)
	return_dn.submit()
	frappe.db.commit()
	return {"name": return_dn.name, "return_against": delivery_note_name}
@frappe.whitelist()
def create_credit_note_from_return(return_dn_name):
	from erpnext.stock.doctype.delivery_note.delivery_note import make_sales_invoice
	si = make_sales_invoice(return_dn_name)
	si.is_return = 1
	si.return_against = frappe.db.get_value("Delivery Note", return_dn_name, "return_against") or ""
	si.insert(ignore_permissions=True)
	si.submit()
	frappe.db.commit()
	return {"name": si.name, "return_dn": return_dn_name}
@frappe.whitelist()
def get_item_batches_and_serials(item_code, warehouse=""):
	item_info = frappe.db.get_value("Item", item_code, ["has_batch_no", "has_serial_no"], as_dict=True) or {}
	batches = frappe.get_all("Batch", filters={"item": item_code, "disabled": 0}, fields=["name", "expiry_date", "batch_qty"], order_by="expiry_date asc", limit_page_length=100)
	serial_filters = {"item_code": item_code, "status": "Active", **({"warehouse": warehouse} if warehouse else {})}
	serials = frappe.get_all("Serial No", filters=serial_filters, fields=["name", "warehouse", "batch_no"], limit_page_length=100)
	return {"has_batch_no": item_info.get("has_batch_no", 0), "has_serial_no": item_info.get("has_serial_no", 0), "batches": batches, "serials": serials}
@frappe.whitelist()
def create_direct_purchase_receipt(supplier, target_warehouse, items_json):
	items = json.loads(items_json) if isinstance(items_json, str) else items_json
	pr = frappe.new_doc("Purchase Receipt")
	pr.supplier = supplier
	pr.set_warehouse = target_warehouse
	pr.set("items", [{"item_code": r.get("item_code"), "qty": flt(r.get("qty") or 0), "warehouse": r.get("warehouse") or target_warehouse, "rate": flt(r.get("rate") or 0)} for r in (items or []) if r.get("item_code") and flt(r.get("qty") or 0) > 0])
	pr.insert(ignore_permissions=True)
	pr.submit()
	frappe.db.commit()
	return {"name": pr.name, "supplier": supplier}
@frappe.whitelist()
def get_draft_reconciliations():
	return frappe.get_all("Stock Reconciliation", filters={"docstatus": 0}, fields=["name", "posting_date", "posting_time", "purpose", "expense_account", "difference_amount", "owner", "creation"], order_by="creation desc", limit_page_length=50)
@frappe.whitelist()
def approve_stock_reconciliation(sr_name):
	doc = frappe.get_doc("Stock Reconciliation", sr_name)
	doc.submit()
	frappe.db.commit()
	return {"name": doc.name, "docstatus": doc.docstatus}
@frappe.whitelist()
def get_low_stock_alerts():
	return frappe.db.sql("""SELECT b.item_code, i.item_name, b.warehouse, b.actual_qty, ir.warehouse_reorder_level AS reorder_level, ir.warehouse_reorder_qty AS reorder_qty FROM `tabBin` b INNER JOIN `tabItem Reorder` ir ON ir.parent = b.item_code AND ir.warehouse = b.warehouse INNER JOIN `tabItem` i ON i.name = b.item_code WHERE i.disabled = 0 AND ir.warehouse_reorder_level > 0 AND b.actual_qty <= ir.warehouse_reorder_level ORDER BY (ir.warehouse_reorder_level - b.actual_qty) DESC LIMIT 100""", as_dict=True)
@frappe.whitelist()
def get_dashboard_overview():
	total_skus = frappe.db.count("Item", {"disabled": 0, "is_stock_item": 1})
	bin_agg = frappe.db.sql("SELECT COALESCE(SUM(actual_qty), 0), COALESCE(SUM(stock_value), 0) FROM `tabBin`")[0]
	todays_dispatch = frappe.db.count("Delivery Note", {"docstatus": 1, "is_return": 0, "posting_date": nowdate()})
	todays_receiving = frappe.db.count("Purchase Receipt", {"docstatus": 1, "is_return": 0, "posting_date": nowdate()})
	pending_orders = frappe.db.count("Sales Order", {"docstatus": 1, "custom_fulfillment_status": ["in", ["Pending", "Ready to Deliver"]]})
	active_picklists = frappe.db.count("Pick List", {"docstatus": 0})
	low_stock_count = len(get_low_stock_alerts())
	total_warehouses = frappe.db.count("Warehouse", {"is_group": 0, "disabled": 0})
	pending_approvals_count = frappe.db.count("Stock Reconciliation", {"docstatus": 0})
	return {"total_skus": total_skus, "total_stock_qty": flt(bin_agg[0]), "total_inventory_value": flt(bin_agg[1]), "todays_dispatch": todays_dispatch, "todays_receiving": todays_receiving, "pending_orders": pending_orders, "active_picklists": active_picklists, "low_stock_count": low_stock_count, "total_warehouses": total_warehouses, "pending_approvals_count": pending_approvals_count}
@frappe.whitelist()
def get_product_lookup(code):
	code = (code or "").strip()
	item_code = frappe.db.get_value("Item Barcode", {"barcode": code}, "parent")
	if not item_code and frappe.db.exists("Item", code):
		item_code = code
	if not item_code:
		frappe.throw(_("Item not found for code: {0}").format(code))
	item = frappe.db.get_value("Item", item_code, ["item_code", "item_name", "image", "stock_uom", "description"], as_dict=True)
	barcodes = frappe.get_all("Item Barcode", filters={"parent": item_code}, fields=["barcode", "barcode_type", "uom"])
	bins = frappe.get_all("Bin", filters={"item_code": item_code}, fields=["warehouse", "actual_qty", "reserved_qty", "projected_qty", "stock_value"], order_by="actual_qty desc")
	return {"item": item, "barcodes": barcodes, "bins": bins}
@frappe.whitelist()
def get_inventory_overview(warehouse="", search=""):
	conditions = ["i.disabled = 0"]
	params = {}
	if warehouse:
		conditions.append("b.warehouse = %(wh)s")
		params["wh"] = warehouse
	if search:
		conditions.append("(i.name LIKE %(q)s OR i.item_name LIKE %(q)s OR EXISTS (SELECT 1 FROM `tabItem Barcode` ib WHERE ib.parent = i.name AND ib.barcode LIKE %(q)s))")
		params["q"] = f"%{search.strip()}%"
	where_clause = " AND ".join(conditions)
	return frappe.db.sql(f"SELECT b.item_code, i.item_name, i.image, i.stock_uom, b.warehouse, b.actual_qty, b.reserved_qty, (b.actual_qty - b.reserved_qty) AS available_qty, b.stock_value FROM `tabBin` b JOIN `tabItem` i ON i.name = b.item_code WHERE {where_clause} ORDER BY b.actual_qty DESC LIMIT 200", params, as_dict=True)
@frappe.whitelist()
def get_stock_movements(warehouse="", item_code="", limit=50):
	filters = {"is_cancelled": 0}
	if warehouse:
		filters["warehouse"] = warehouse
	if item_code:
		filters["item_code"] = item_code
	return frappe.get_all("Stock Ledger Entry", filters=filters, fields=["posting_date", "posting_time", "voucher_type", "voucher_no", "item_code", "warehouse", "actual_qty", "qty_after_transaction"], order_by="creation desc", limit_page_length=cint(limit or 50))
@frappe.whitelist()
def get_replenishment_suggestions():
	alerts = get_low_stock_alerts()
	suggestions = []
	for row in alerts:
		source = frappe.get_all("Bin", filters={"item_code": row["item_code"], "warehouse": ["!=", row["warehouse"]], "actual_qty": [">", 0]}, fields=["warehouse", "actual_qty"], order_by="actual_qty desc", limit_page_length=1)
		row_data = dict(row)
		row_data["source_warehouse"] = source[0]["warehouse"] if source else None
		row_data["source_qty"] = flt(source[0]["actual_qty"]) if source else 0
		suggestions.append(row_data)
	return suggestions
@frappe.whitelist()
def create_supplier_return(pr_name, items_json):
	from erpnext.stock.doctype.purchase_receipt.purchase_receipt import make_purchase_return
	items = json.loads(items_json) if isinstance(items_json, str) else items_json
	qty_map = {}
	for row in (items or []):
		key = row.get("purchase_receipt_item") or row.get("name") or row.get("item_code")
		if key:
			qty_map[key] = abs(flt(row.get("qty") or 0))
	ret = make_purchase_return(pr_name)
	kept_items = []
	for item in ret.items:
		req_qty = qty_map.get(item.purchase_receipt_item) or qty_map.get(item.item_code)
		if req_qty:
			item.qty = -abs(flt(req_qty))
			kept_items.append(item)
	if kept_items:
		ret.set("items", kept_items)
	ret.insert(ignore_permissions=True)
	ret.submit()
	frappe.db.commit()
	return {"return_purchase_receipt": ret.name}
@frappe.whitelist()
def reject_stock_reconciliation(sr_name, reason=""):
	user_roles = frappe.get_roles(frappe.session.user)
	if frappe.session.user != "Administrator" and not any(r in user_roles for r in ("Stock Manager", "System Manager")):
		frappe.throw(_("Only Stock Manager or System Manager can reject Stock Reconciliation"), frappe.PermissionError)
	if reason:
		doc = frappe.get_doc("Stock Reconciliation", sr_name)
		doc.add_comment("Comment", f"Rejected: {reason}")
	frappe.delete_doc("Stock Reconciliation", sr_name, ignore_permissions=True)
	frappe.db.commit()
	return {"rejected": sr_name}
@frappe.whitelist()
def get_label_printing_items(search=""):
	params = {}
	search_cond = ""
	if search:
		search_cond = "AND (i.name LIKE %(q)s OR i.item_name LIKE %(q)s OR EXISTS (SELECT 1 FROM `tabItem Barcode` ib2 WHERE ib2.parent = i.name AND ib2.barcode LIKE %(q)s))"
		params["q"] = f"%{search.strip()}%"
	return frappe.db.sql(f"SELECT i.item_code, i.item_name, i.stock_uom, i.image, (SELECT ib.barcode FROM `tabItem Barcode` ib WHERE ib.parent = i.name ORDER BY ib.idx ASC LIMIT 1) AS barcode FROM `tabItem` i WHERE i.disabled = 0 AND i.is_stock_item = 1 {search_cond} ORDER BY i.item_name ASC LIMIT 50", params, as_dict=True)
@frappe.whitelist()
def bulk_import_bins(bins_text, parent_warehouse="", company=""):
	company = company or frappe.defaults.get_user_default("Company") or frappe.db.get_single_value("Global Defaults", "default_company")
	abbr = frappe.db.get_value("Company", company, "abbr")
	parent_warehouse = parent_warehouse or frappe.db.get_value("Warehouse", {"company": company, "is_group": 1, "parent_warehouse": ["in", ["", None]]}, "name") or frappe.db.get_value("Warehouse", {"company": company, "is_group": 1}, "name")
	created = 0
	updated = 0
	for raw_line in (bins_text or "").splitlines():
		line = raw_line.strip()
		if not line:
			continue
		parts = [p.strip() for p in (line.split("\t", 1) if "\t" in line else line.split(",", 1))]
		bin_id = parts[0] if parts else ""
		if not bin_id or bin_id.lower() in ("bin id", "bin_id"):
			continue
		seq = cint((parts[1] if len(parts) > 1 else "") or 10)
		zone = bin_id.split("-")[0].strip() if "-" in bin_id else "ZZZ"
		wh_name = frappe.db.get_value("Warehouse", {"warehouse_name": bin_id, "company": company}, "name")
		if wh_name:
			frappe.db.set_value("Warehouse", wh_name, {"custom_zone": zone, "custom_zone_order": seq})
			updated += 1
		else:
			frappe.get_doc({"doctype": "Warehouse", "warehouse_name": bin_id, "parent_warehouse": parent_warehouse, "company": company, "is_group": 0, "custom_zone": zone, "custom_zone_order": seq}).insert(ignore_permissions=True)
			created += 1
	return {"created": created, "updated": updated, "total": created + updated}

@frappe.whitelist()
def link_barcode_to_item(item_code, barcode):
	barcode = (barcode or "").strip()
	if not barcode:
		frappe.throw(_("Barcode is required"))
	if not frappe.db.exists("Item", item_code):
		frappe.throw(_("Item {0} does not exist").format(item_code))
	existing = frappe.db.get_value("Item Barcode", {"barcode": barcode}, "parent")
	if existing:
		frappe.throw(_("Barcode {0} is already linked to Item {1}").format(barcode, existing))
	item = frappe.get_doc("Item", item_code)
	item.append("barcodes", {"barcode": barcode})
	item.save(ignore_permissions=True)
	return {"item_code": item_code, "barcode": barcode}
@frappe.whitelist()
def cancel_dispatch(delivery_note_name, reason=""):
	dn = frappe.get_doc("Delivery Note", delivery_note_name)
	if dn.docstatus != 1:
		frappe.throw(_("Delivery Note {0} is not submitted").format(delivery_note_name))
	dn.add_comment("Comment", f"Dispatch Cancelled: {reason}")
	so_names = {d.against_sales_order for d in dn.items if d.against_sales_order}
	dn.cancel()
	for so_name in so_names:
		frappe.db.set_value("Sales Order", so_name, "custom_fulfillment_status", "Ready to Deliver")
	return {"cancelled": dn.name}

@frappe.whitelist()
def create_stock_adjustment(warehouse, item_code, adj_type, qty, reason="Count Correction"):
	qty = flt(qty)
	if qty <= 0:
		frappe.throw(_("Quantity must be greater than zero"))
	se_type = "Material Receipt" if adj_type == "Increase" else "Material Issue"
	item_row = {"item_code": item_code, "qty": qty}
	if se_type == "Material Receipt":
		item_row["t_warehouse"] = warehouse
	else:
		item_row["s_warehouse"] = warehouse
	se = frappe.get_doc({
		"doctype": "Stock Entry",
		"stock_entry_type": se_type,
		"remarks": f"{adj_type}: {reason}",
		"custom_handled_by": frappe.utils.get_fullname(frappe.session.user),
		"items": [item_row]
	})
	se.insert()
	se.submit()
	return {"stock_entry": se.name}

@frappe.whitelist()
def reverse_stock_entry(stock_entry_name, reason=""):
	se = frappe.get_doc("Stock Entry", stock_entry_name)
	if se.docstatus != 1:
		frappe.throw(_("Stock Entry {0} is not submitted").format(stock_entry_name))
	se.add_comment("Comment", f"Reversed: {reason}")
	se.cancel()
	return {"reversed": se.name}

@frappe.whitelist()
def get_stock_aging_summary(warehouse=""):
	conditions = "b.actual_qty > 0"
	params = {}
	if warehouse:
		conditions += " AND b.warehouse = %(warehouse)s"
		params["warehouse"] = warehouse
	rows = frappe.db.sql(f"""
		SELECT b.item_code, b.warehouse, b.actual_qty, i.item_name, i.stock_uom,
			MAX(sle.posting_date) AS last_posting_date,
			COALESCE(SUM(CASE WHEN sle.actual_qty < 0 AND sle.posting_date >= DATE_SUB(CURDATE(), INTERVAL 30 DAY) THEN ABS(sle.actual_qty) ELSE 0 END), 0) AS issued_30d
		FROM `tabBin` b
		INNER JOIN `tabItem` i ON i.name = b.item_code
		LEFT JOIN `tabStock Ledger Entry` sle ON sle.item_code = b.item_code AND sle.warehouse = b.warehouse AND sle.is_cancelled = 0
		WHERE {conditions}
		GROUP BY b.item_code, b.warehouse
		ORDER BY last_posting_date ASC
	""", params, as_dict=True)
	today = frappe.utils.getdate(frappe.utils.today())
	for r in rows:
		last_date = frappe.utils.getdate(r.get("last_posting_date")) if r.get("last_posting_date") else today
		age_days = max(0, (today - last_date).days)
		r["age_days"] = age_days
		r["age_bucket"] = "0-30d" if age_days <= 30 else ("31-90d" if age_days <= 90 else "90d+")
		issued = flt(r.get("issued_30d") or 0)
		r["issued_30d"] = issued
		r["movement_class"] = "A" if issued >= 50 else ("B" if issued >= 10 else "C")
	return rows

@frappe.whitelist()
def get_notification_center():
	return {
		"low_stock": get_low_stock_alerts()[:15],
		"pending_approvals": get_draft_reconciliations()[:15],
		"pending_pos": get_pending_purchase_orders()[:15]
}
@frappe.whitelist()
def get_dashboard_orders(status_filter="All", search="", page=1, page_size=10):
	filters = {"docstatus": 1, "status": ["not in", ["Closed", "Cancelled"]]}
	status_map = {
		"Pending": ["in", ["Pending", "", None]],
		"To Be Picked": "Ready to Deliver",
		"To Be Packed": "Picking",
		"To Be Dispatched": "Packed",
		"To Be Delivered": "Dispatched",
		"Delivered": "Delivered",
	}
	if status_filter in status_map:
		filters["custom_fulfillment_status"] = status_map[status_filter]
	or_filters = None
	if search:
		or_filters = {"name": ["like", f"%{search}%"], "customer_name": ["like", f"%{search}%"]}
	page = max(1, cint(page or 1))
	page_size = min(100, max(1, cint(page_size or 10)))
	start = (page - 1) * page_size
	if search:
		total = len(frappe.get_all("Sales Order", filters=filters, or_filters=or_filters, pluck="name"))
	else:
		total = frappe.db.count("Sales Order", filters=filters)
		orders = frappe.get_all(
		"Sales Order",
		filters=filters,
		or_filters=or_filters,
		fields=["name", "customer_name", "transaction_date", "delivery_date", "total_qty", "grand_total", "custom_fulfillment_status", "status"],
		order_by="modified desc",
		start=start, page_length=page_size,
	)
	return {"orders": orders, "total": total, "page": page, "page_size": page_size}
@frappe.whitelist()
def get_stock_reconciliation_details(sr_name):
	sr = frappe.get_doc("Stock Reconciliation", sr_name)
	return {"name": sr.name, "posting_date": str(sr.posting_date), "posting_time": str(sr.posting_time), "set_warehouse": sr.set_warehouse or "", "owner": sr.owner, "custom_handled_by": sr.get("custom_handled_by") or sr.owner, "docstatus": sr.docstatus, "items": [{"item_code": r.item_code, "item_name": r.item_name or frappe.db.get_value("Item", r.item_code, "item_name"), "warehouse": r.warehouse, "current_qty": flt(r.current_qty), "qty": flt(r.qty), "quantity_difference": flt(r.qty) - flt(r.current_qty), "valuation_rate": flt(r.valuation_rate), "amount_difference": flt(r.amount_difference)} for r in sr.items]}
	
