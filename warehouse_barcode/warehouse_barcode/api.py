import json
import frappe
from frappe import _
from frappe.utils import nowdate, getdate
from frappe.model.naming import make_autoname
from erpnext.selling.doctype.sales_order.sales_order import create_pick_list
from erpnext.stock.doctype.pick_list.pick_list import create_delivery_note
from erpnext.stock.doctype.delivery_note.delivery_note import make_sales_invoice


def generate_daily_tracking_id():
    dt = getdate(nowdate())
    prefix = dt.strftime("%y-%m-%d-")
    return make_autoname(f"{prefix}.####")


@frappe.whitelist()
def mark_ready_to_deliver(sales_order):
    doc = frappe.get_doc("Sales Order", sales_order)
    if doc.docstatus != 1:
        frappe.throw(_("Sales Order must be submitted first."))
    doc.db_set("custom_fulfillment_status", "Ready to Deliver")
    return True


@frappe.whitelist()
def get_ready_orders():
    return frappe.get_all(
        "Sales Order",
        filters={
            "docstatus": 1,
            "custom_fulfillment_status": "Ready to Deliver",
            "status": ["not in", ["Completed", "Closed", "Cancelled"]]
        },
        fields=["name", "customer", "customer_name", "transaction_date", "grand_total", "total_qty"],
        order_by="transaction_date asc, creation asc"
    )


@frappe.whitelist()
def create_wave_pick_list(sales_orders_json):
    sales_orders = json.loads(sales_orders_json)
    if not sales_orders:
        frappe.throw(_("Select at least one Sales Order."))

    master_pl = None
    for idx, so_name in enumerate(sales_orders):
        pl = create_pick_list(so_name)
        if idx == 0:
            master_pl = pl
        else:
            for item in pl.locations:
                master_pl.append("locations", item.as_dict())

    for row in master_pl.locations:
        row.custom_zone = frappe.db.get_value("Warehouse", row.warehouse, "custom_zone") or "ZZZ"

    master_pl.locations.sort(key=lambda x: (x.custom_zone or "ZZZ", x.warehouse or "", x.item_code or ""))
    for i, row in enumerate(master_pl.locations, start=1):
        row.idx = i

    master_pl.insert()

    for so_name in sales_orders:
        frappe.db.set_value("Sales Order", so_name, "custom_fulfillment_status", "Picking")

    return master_pl.name


@frappe.whitelist()
def get_pick_lists_by_status(status="active", search=""):
    docstatus = 0 if status == "active" else 1
    filters = {"docstatus": docstatus}
    if search:
        filters["name"] = ["like", f"%{search.strip()}%"]

    pick_lists = frappe.get_all(
        "Pick List",
        filters=filters,
        fields=["name", "creation", "modified", "owner"],
        order_by="creation desc",
        limit=100
    )

    result = []
    for pl in pick_lists:
        locs = frappe.get_all(
            "Pick List Item",
            filters={"parent": pl.name},
            fields=["sales_order", "item_code", "item_name", "warehouse", "custom_zone", "qty", "picked_qty"],
            order_by="idx asc"
        )
        if not locs:
            continue

        orders_map = {}
        for r in locs:
            so = r.sales_order or "DIRECT"
            if so not in orders_map:
                so_info = frappe.db.get_value(
                    "Sales Order", so, ["customer_name", "custom_fulfillment_status"], as_dict=True
                ) or {}
                dn_list = frappe.get_all("Delivery Note Item", filters={"against_sales_order": so}, pluck="parent") or [""]
                existing_dn = frappe.db.get_value(
                    "Delivery Note",
                    {"custom_pick_list": pl.name, "docstatus": 1, "name": ["in", dn_list]},
                    ["name", "custom_tracking_id", "custom_delivery_mode", "custom_delivery_man"],
                    as_dict=True
                )
                orders_map[so] = {
                    "sales_order": so,
                    "customer_name": so_info.get("customer_name", "Walk-in / Stock"),
                    "fulfillment_status": so_info.get("custom_fulfillment_status", "Picking"),
                    "packed": bool(existing_dn),
                    "delivery_note": existing_dn.name if existing_dn else None,
                    "tracking_id": existing_dn.custom_tracking_id if existing_dn else "",
                    "delivery_mode": existing_dn.custom_delivery_mode if existing_dn else "",
                    "delivery_man": existing_dn.custom_delivery_man if existing_dn else "",
                    "items": []
                }
            orders_map[so]["items"].append({
                "item_code": r.item_code,
                "item_name": r.item_name,
                "warehouse": r.warehouse,
                "zone": r.custom_zone or "-",
                "qty": int(r.qty or 0),
                "picked_qty": int(r.picked_qty or 0)
            })

        orders_list = list(orders_map.values())
        packed_count = sum(1 for o in orders_list if o["packed"])

        result.append({
            "name": pl.name,
            "creation": str(pl.creation)[:16],
            "completed_on": str(pl.modified)[:16],
            "created_by": frappe.utils.get_fullname(pl.owner),
            "orders_count": len(orders_list),
            "packed_count": packed_count,
            "total_qty": int(sum(r.qty or 0 for r in locs)),
            "orders": orders_list
        })

    return result


@frappe.whitelist()
def resolve_barcode(barcode):
    barcode = barcode.strip()

    if frappe.db.exists("Pick List", barcode):
        return {"type": "Pick List", "name": barcode}

    item_code = frappe.db.get_value("Item Barcode", {"barcode": barcode}, "parent")
    if item_code:
        item = frappe.db.get_value("Item", item_code, ["name", "item_name"], as_dict=True)
        return {"type": "Item", "item": item}

    if frappe.db.exists("Item", barcode):
        item = frappe.db.get_value("Item", barcode, ["name", "item_name"], as_dict=True)
        return {"type": "Item", "item": item}

    batch = frappe.db.get_value("Batch", barcode, ["name", "item"], as_dict=True)
    if batch:
        item = frappe.db.get_value("Item", batch.item, ["name", "item_name"], as_dict=True)
        return {"type": "Batch", "batch_no": batch.name, "item": item}

    serial = frappe.db.get_value("Serial No", barcode, ["name", "item_code"], as_dict=True)
    if serial:
        item = frappe.db.get_value("Item", serial.item_code, ["name", "item_name"], as_dict=True)
        return {"type": "Serial No", "serial_no": serial.name, "item": item}

    frappe.throw(_("Unrecognized barcode or Pick List ID: {0}").format(barcode))


@frappe.whitelist()
def get_pick_list_pack_state(pick_list_name):
    pick_list_name = pick_list_name.strip()
    if not frappe.db.exists("Pick List", pick_list_name):
        frappe.throw(_("Pick List {0} not found.").format(pick_list_name))

    pl = frappe.get_doc("Pick List", pick_list_name)
    orders_map = {}

    for row in pl.locations:
        so = row.sales_order or "DIRECT"
        if so not in orders_map:
            so_info = frappe.db.get_value(
                "Sales Order", so, ["customer_name", "custom_fulfillment_status"], as_dict=True
            ) or {}
            dn_list = frappe.get_all("Delivery Note Item", filters={"against_sales_order": so}, pluck="parent") or [""]
            existing_dn = frappe.db.get_value(
                "Delivery Note",
                {"custom_pick_list": pick_list_name, "docstatus": 1, "name": ["in", dn_list]},
                ["name", "custom_tracking_id", "custom_delivery_mode", "custom_delivery_man"],
                as_dict=True
            )
            orders_map[so] = {
                "sales_order": so,
                "customer_name": so_info.get("customer_name", "Walk-in / Stock"),
                "packed": bool(existing_dn),
                "delivery_note": existing_dn.name if existing_dn else None,
                "tracking_id": existing_dn.custom_tracking_id if existing_dn else None,
                "delivery_mode": existing_dn.custom_delivery_mode if existing_dn else "In-House Delivery",
                "delivery_man": existing_dn.custom_delivery_man if existing_dn else "",
                "items": []
            }

        orders_map[so]["items"].append({
            "item_code": row.item_code,
            "item_name": row.item_name,
            "warehouse": row.warehouse,
            "zone": row.custom_zone,
            "required_qty": row.qty,
            "scanned_qty": row.qty if orders_map[so]["packed"] else 0
        })

    orders_list = list(orders_map.values())
    all_packed = all(o["packed"] for o in orders_list) and len(orders_list) > 0

    return {
        "pick_list": pl.name,
        "orders": orders_list,
        "all_packed": all_packed
    }


@frappe.whitelist()
def finalize_packed_order(pick_list_name, sales_order, scanned_items_json):
    scanned_items = json.loads(scanned_items_json)
    pl = frappe.get_doc("Pick List", pick_list_name)

    required_map = {}
    for row in pl.locations:
        if (row.sales_order or "DIRECT") == sales_order:
            required_map[row.item_code] = required_map.get(row.item_code, 0) + row.qty
            row.picked_qty = row.qty

    scanned_map = {i["item_code"]: float(i["scanned_qty"]) for i in scanned_items}

    for item_code, req_qty in required_map.items():
        if scanned_map.get(item_code, 0) != req_qty:
            frappe.throw(
                _("Scan Verification Failed for {0}: Scanned {1} of {2} required.").format(
                    item_code, scanned_map.get(item_code, 0), req_qty
                )
            )

    if pl.docstatus == 0:
        pl.save()

    dn = create_delivery_note(pick_list_name)
    dn.items = [d for d in dn.items if d.against_sales_order == sales_order]
    if not dn.items:
        frappe.throw(_("No items found for Sales Order {0} in Pick List.").format(sales_order))

    tracking_id = generate_daily_tracking_id()
    dn.custom_tracking_id = tracking_id
    dn.custom_pick_list = pick_list_name
    dn.insert()
    dn.submit()

    frappe.db.set_value("Sales Order", sales_order, "custom_fulfillment_status", "Packed")

    state = get_pick_list_pack_state(pick_list_name)
    if state["all_packed"] and pl.docstatus == 0:
        pl.reload()
        pl.submit()

    return {
        "delivery_note": dn.name,
        "tracking_id": tracking_id,
        "all_packed": state["all_packed"]
    }


@frappe.whitelist()
def assign_delivery_handover(delivery_note_name, delivery_mode, delivery_man=""):
    dn = frappe.get_doc("Delivery Note", delivery_note_name)
    handover_person = "Counter Handover" if delivery_mode == "Direct Customer Handover" else (delivery_man or "In-House Driver")
    dn.db_set("custom_delivery_mode", delivery_mode)
    dn.db_set("custom_delivery_man", handover_person)

    so = frappe.db.get_value("Delivery Note Item", {"parent": delivery_note_name}, "against_sales_order")
    if so:
        frappe.db.set_value("Sales Order", so, "custom_fulfillment_status", "Dispatched")

    return {"delivery_note": dn.name, "delivery_mode": delivery_mode, "delivery_man": handover_person}


@frappe.whitelist()
def create_and_get_invoice(delivery_note_name):
    existing = frappe.db.get_value(
        "Sales Invoice Item", {"delivery_note": delivery_note_name, "docstatus": 1}, "parent"
    )
    if existing:
        return existing

    si = make_sales_invoice(delivery_note_name)
    si.insert()
    si.submit()
    return si.name
@frappe.whitelist()
def get_insights_summary(date_range="today"):
    from frappe.utils import add_days

    today = nowdate()
    if date_range == "today":
        start_date, end_date = today, today
    elif date_range == "yesterday":
        yest = add_days(today, -1)
        start_date, end_date = yest, yest
    elif date_range == "week":
        start_date, end_date = add_days(today, -7), today
    else:
        start_date, end_date = "2000-01-01", today

    to_pick = frappe.db.count("Sales Order", {
        "docstatus": 1,
        "custom_fulfillment_status": "Ready to Deliver",
        "status": ["not in", ["Completed", "Closed", "Cancelled"]]
    })

    picking_orders = frappe.db.count("Sales Order", {
        "docstatus": 1,
        "custom_fulfillment_status": "Picking",
        "status": ["not in", ["Completed", "Closed", "Cancelled"]]
    })

    packed = frappe.db.count("Delivery Note", {
        "docstatus": 1,
        "posting_date": ["between", [start_date, end_date]]
    })

    dispatched = frappe.db.count("Delivery Note", {
        "docstatus": 1,
        "posting_date": ["between", [start_date, end_date]],
        "custom_delivery_man": ["is", "set"]
    })

    completed_picklists = frappe.db.count("Pick List", {
        "docstatus": 1,
        "modified": ["between", [f"{start_date} 00:00:00", f"{end_date} 23:59:59"]]
    })

    recent_dispatches = frappe.get_all(
        "Delivery Note",
        filters={
            "docstatus": 1,
            "posting_date": ["between", [start_date, end_date]]
        },
        fields=[
            "name", "customer_name", "posting_date", "total_qty",
            "custom_tracking_id", "custom_delivery_mode", "custom_delivery_man"
        ],
        order_by="creation desc",
        limit=25
    )

    for dn in recent_dispatches:
        dn["sales_order"] = frappe.db.get_value("Delivery Note Item", {"parent": dn.name}, "against_sales_order") or "-"

    return {
        "to_pick": to_pick,
        "picking": picking_orders,
        "packed": packed,
        "dispatched": dispatched,
        "completed_picklists": completed_picklists,
        "recent_dispatches": recent_dispatches
    }
