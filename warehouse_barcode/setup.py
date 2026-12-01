import json
import frappe
from frappe.custom.doctype.custom_field.custom_field import create_custom_fields


def after_install():
    setup_custom_fields()
    setup_workspace()
    setup_print_formats()


def setup_custom_fields():
    custom_fields = {
        "Sales Order": [
            {
                "fieldname": "custom_fulfillment_status",
                "label": "Fulfillment Status",
                "fieldtype": "Select",
                "options": "Pending\nReady to Deliver\nPicking\nPacked\nDispatched\nDelivered",
                "default": "Pending",
                "insert_after": "status",
                "allow_on_submit": 1,
                "in_standard_filter": 1,
            }
        ],
        "Warehouse": [
            {
                "fieldname": "custom_zone",
                "label": "Zone",
                "fieldtype": "Data",
                "insert_after": "warehouse_name",
            }
        ],
        "Pick List Item": [
            {
                "fieldname": "custom_zone",
                "label": "Zone",
                "fieldtype": "Data",
                "insert_after": "warehouse",
                "read_only": 1,
            }
        ],
        "Delivery Note": [
            {
                "fieldname": "custom_tracking_id",
                "label": "Tracking ID",
                "fieldtype": "Data",
                "insert_after": "customer_name",
                "read_only": 1,
                "in_standard_filter": 1,
            },
            {
                "fieldname": "custom_pick_list",
                "label": "Pick List",
                "fieldtype": "Link",
                "options": "Pick List",
                "insert_after": "custom_tracking_id",
                "read_only": 1,
            },
            {
                "fieldname": "custom_delivery_mode",
                "label": "Delivery Mode",
                "fieldtype": "Select",
                "options": "In-House Delivery\nDirect Customer Handover",
                "default": "In-House Delivery",
                "insert_after": "custom_pick_list",
                "allow_on_submit": 1,
            },
            {
                "fieldname": "custom_delivery_man",
                "label": "Delivery Man",
                "fieldtype": "Data",
                "insert_after": "custom_delivery_mode",
                "allow_on_submit": 1,
            },
            {
                "fieldname": "custom_packed_by",
                "label": "Packed / Handled By",
                "fieldtype": "Data",
                "insert_after": "custom_delivery_man",
                "read_only": 1,
                "allow_on_submit": 1,
            },
        ], 
        "Purchase Receipt": [{
            "fieldname": "custom_handled_by",
            "label": "Handled / Verified By",
            "fieldtype": "Data",
            "read_only": 1,
            "allow_on_submit": 1,
            }],
        "Stock Entry": [{
            "fieldname": "custom_handled_by",
            "label": "Handled / Verified By",
            "fieldtype": "Data",
            "read_only": 1,
            "allow_on_submit": 1,
            }],
        "Stock Reconciliation": [{
            "fieldname": "custom_handled_by",
            "label": "Handled / Verified By",
            "fieldtype": "Data",
            "read_only": 1,
            "allow_on_submit": 1,
            }],
    }
    create_custom_fields(custom_fields, update=True)


def setup_workspace():
    if not frappe.db.exists("Workspace", "Warehouse Hub"):
        ws = frappe.get_doc({
            "doctype": "Workspace",
            "name": "Warehouse Hub",
            "title": "Warehouse Hub",
            "label": "Warehouse Hub",
            "module": "Warehouse Barcode",
            "icon": "scan",
            "public": 1,
            "is_hidden": 0,
            "content": json.dumps([
                {"id": "hdr1", "type": "header", "data": {"text": "<span class=\"h4\"><b>Warehouse Barcode Operations</b></span>", "col": 12}},
                {"id": "sc1", "type": "shortcut", "data": {"shortcut_name": "Warehouse Hub", "col": 4}},
                {"id": "sc2", "type": "shortcut", "data": {"shortcut_name": "Sales Order", "col": 4}},
                {"id": "sc3", "type": "shortcut", "data": {"shortcut_name": "Pick List", "col": 4}},
            ]),
            "shortcuts": [
                {
                    "label": "Warehouse Hub",
                    "type": "Page",
                    "link_to": "barcode-scanner",
                    "color": "Purple",
                },
                {
                    "label": "Sales Order",
                    "type": "DocType",
                    "link_to": "Sales Order",
                    "color": "Blue",
                },
                {
                    "label": "Pick List",
                    "type": "DocType",
                    "link_to": "Pick List",
                    "color": "Green",
                },
            ],
        })
        ws.insert(ignore_permissions=True)

    if frappe.db.exists("DocType", "Desktop Icon") and not frappe.db.exists("Desktop Icon", {"label": "Warehouse Hub"}):
        di = frappe.get_doc({
            "doctype": "Desktop Icon",
            "label": "Warehouse Hub",
            "app": "warehouse_barcode",
            "icon_type": "Link",
            "link_type": "External",
            "link": "/desk/warehouse-barcode/barcode-scanner",
            "icon": "scan",
            "color": "#7c3aed",
            "standard": 0,
        })
        if di.meta.has_field("logo_url"):
            di.logo_url = "/assets/warehouse_barcode/images/warehouse_barcode_icon.svg"
        di.insert(ignore_permissions=True)


def setup_print_formats():
    wave_pick_html = """<style>
    @page { size: A5 portrait; margin: 6mm; }
    .wpl-wrap { font-family: Arial, sans-serif; font-size: 9.5pt; color: #111; }
    .wpl-hdr { border-bottom: 1.5px solid #111; padding-bottom: 4px; margin-bottom: 6px; display: flex; justify-content: space-between; align-items: flex-end; }
    .wpl-title { font-size: 12pt; font-weight: 700; }
    .wpl-meta { font-size: 8.5pt; line-height: 1.3; text-align: right; }
    .wpl-table { width: 100%; border-collapse: collapse; font-size: 8.5pt; }
    .wpl-table th, .wpl-table td { border: 1px solid #333; padding: 3px 4px; vertical-align: top; }
    .wpl-table th { background: #f3f4f6; font-weight: 700; text-align: left; }
    .wpl-chk { text-align: center; width: 28px; font-weight: 700; }
</style>
<div class="wpl-wrap">
    <div class="wpl-hdr">
        <div>
            <div class="wpl-title">WAVE PICK LIST</div>
            <div><strong>{{ doc.name }}</strong></div>
        </div>
        <div class="wpl-meta">
            <div><strong>Date:</strong> {{ frappe.utils.formatdate(doc.creation) }}</div>
            <div><strong>Company:</strong> {{ doc.company or "" }}</div>
        </div>
    </div>
    <table class="wpl-table">
        <thead>
            <tr>
                <th>#</th>
                <th>Zone</th>
                <th>Warehouse</th>
                <th>Item</th>
                <th style="text-align:right;">Qty</th>
                <th>Order</th>
                <th class="wpl-chk">[ ]</th>
            </tr>
        </thead>
        <tbody>
            {% for row in doc.locations %}
            <tr>
                <td>{{ loop.index }}</td>
                <td>{{ row.custom_zone or "" }}</td>
                <td>{{ row.warehouse or "" }}</td>
                <td>
                    <strong>{{ row.item_code }}</strong>
                    {% if row.item_name and row.item_name != row.item_code %}
                    <div style="font-size:7.5pt; color:#444;">{{ row.item_name }}</div>
                    {% endif %}
                </td>
                <td style="text-align:right; white-space:nowrap;">{{ row.qty }} {{ row.uom or "" }}</td>
                <td>{{ row.sales_order or "" }}</td>
                <td class="wpl-chk">[ ]</td>
            </tr>
            {% endfor %}
        </tbody>
    </table>
</div>"""

    delivery_label_html = """<style>
    @page { size: A5 portrait; margin: 6mm; }
    .bdl-wrap { font-family: Arial, sans-serif; font-size: 9.5pt; color: #111; }
    .bdl-hdr { border-bottom: 1.5px solid #111; padding-bottom: 4px; margin-bottom: 6px; display: flex; justify-content: space-between; align-items: flex-start; }
    .bdl-trk { font-size: 12pt; font-weight: 700; }
    .bdl-meta { font-size: 8.5pt; text-align: right; line-height: 1.3; }
    .bdl-box { border: 1px solid #ccc; padding: 5px 6px; margin-bottom: 6px; font-size: 8.5pt; line-height: 1.35; }
    .bdl-table { width: 100%; border-collapse: collapse; font-size: 8.5pt; margin-bottom: 6px; }
    .bdl-table th, .bdl-table td { border: 1px solid #333; padding: 3px 4px; vertical-align: top; }
    .bdl-table th { background: #f3f4f6; font-weight: 700; text-align: left; }
    .bdl-ftr { border-top: 1px solid #333; padding-top: 5px; font-size: 8.5pt; line-height: 1.4; }
</style>
{% set staff_name = doc.custom_packed_by or frappe.db.get_value("User", doc.modified_by, "full_name") or doc.modified_by %}
<div class="bdl-wrap">
    <div class="bdl-hdr">
        <div>
            <div style="font-size:8pt; text-transform:uppercase; color:#555;">Tracking ID</div>
            <div class="bdl-trk">{{ doc.custom_tracking_id or doc.name }}</div>
        </div>
        <div class="bdl-meta">
            <div><strong>DN:</strong> {{ doc.name }}</div>
            <div><strong>Date:</strong> {{ frappe.utils.formatdate(doc.posting_date) }}</div>
        </div>
    </div>
    <div class="bdl-box">
        <div><strong>Customer:</strong> {{ doc.customer_name or doc.customer }}</div>
        {% if doc.contact_display or doc.contact_mobile %}
        <div><strong>Contact:</strong> {{ doc.contact_display or "" }}{% if doc.contact_mobile %} ({{ doc.contact_mobile }}){% endif %}</div>
        {% endif %}
        {% if doc.address_display %}
        <div><strong>Address:</strong> {{ doc.address_display | striptags }}</div>
        {% endif %}
    </div>
    <table class="bdl-table">
        <thead>
            <tr>
                <th style="width:26px;">#</th>
                <th>Item</th>
                <th style="width:70px; text-align:right;">Qty</th>
            </tr>
        </thead>
        <tbody>
            {% for item in doc.items %}
            <tr>
                <td>{{ loop.index }}</td>
                <td>
                    <strong>{{ item.item_code }}</strong>
                    {% if item.item_name and item.item_name != item.item_code %}
                    <div style="font-size:7.5pt; color:#444;">{{ item.item_name }}</div>
                    {% endif %}
                </td>
                <td style="text-align:right; white-space:nowrap;">{{ item.qty }} {{ item.uom or "" }}</td>
            </tr>
            {% endfor %}
        </tbody>
    </table>
    <div class="bdl-ftr">
        <div><strong>Delivery Mode:</strong> {{ doc.custom_delivery_mode or "-" }}</div>
        <div><strong>Driver:</strong> {{ doc.custom_delivery_man or "-" }}</div>
        <div><strong>Packed / Handled By:</strong> {{ staff_name or "-" }}</div>
    </div>
</d</div>"""
    grn_slip_html = """<style>
    @page { size: A5 portrait; margin: 6mm; } .grn { font-family: Arial, sans-serif; font-size: 9pt; line-height: 1.3; } .grn table { width: 100%; border-collapse: collapse; margin-top: 6px; } .grn th, .grn td { border: 1px solid #333; padding: 3px 4px; text-align: left; }</style>
    <div class="grn"><h3 style="margin:0 0 4px 0;">RECEIPT & PUT-AWAY SLIP</h3>
    <div><strong>PR:</strong> {{ doc.name }} | <strong>PO Ref:</strong> {{ doc.items[0].purchase_order if doc.items else "-" }}</div>
    <div><strong>Date:</strong> {{ frappe.utils.formatdate(doc.posting_date) }} | <strong>Supplier:</strong> {{ doc.supplier_name or doc.supplier }}</div>
    <table><thead><tr><th>#</th><th>Item</th><th>Qty</th><th>Warehouse</th></tr></thead><tbody>{% for row in doc.items %}<tr><td>{{ loop.index }}</td><td>{{ row.item_code }}{% if row.item_name and row.item_name != row.item_code %} - {{ row.item_name }}{% endif %}</td><td>{{ row.qty }} {{ row.uom or "" }}</td><td>{{ row.warehouse or "" }}</td></tr>{% endfor %}</tbody></table>
    <div style="margin-top:6px;">Handled / Verified By: {{ doc.custom_handled_by or doc.owner }}</div></div>"""
    item_barcode_html = """<style>
    @page { size: A5 portrait; margin: 6mm; } .ibl { font-family: Arial, sans-serif; font-size: 9pt; } .ibl-card { border: 1px solid #333; padding: 6px; margin-bottom: 6px; page-break-inside: avoid; } .ibl-bc { font-family: monospace; font-size: 14pt; letter-spacing: 2px; border: 1px dashed #333; padding: 4px; margin-top: 4px; text-align: center; }</style>
    <div class="ibl">{% for row in doc.items %}<div class="ibl-card"><div><strong>{{ row.item_code }}</strong> - {{ row.item_name }}</div><div>Qty: {{ row.qty }} {{ row.uom or "" }}</div><div class="ibl-bc">*{{ row.item_code }}*</div></div>{% endfor %}</div>"""
    bin_barcode_html = """<style>
    @page { size: A5 portrait; margin: 6mm; } .bin { font-family: Arial, sans-serif; border: 2px solid #000; padding: 10px; } .bin-bc { font-family: monospace; font-size: 16pt; font-weight: bold; letter-spacing: 2px; border: 2px dashed #000; padding: 8px; margin-top: 8px; text-align: center; }</style>
    <div class="bin"><div style="font-size:13pt; font-weight:bold;">{{ doc.warehouse_name or doc.name }}</div><div>Zone: {{ doc.custom_zone or "ZZZ" }}</div><div>Company: {{ doc.company or "" }}</div><div class="bin-bc">{{ doc.name }}</div></div>"""
    formats = [
        {
            "name": "Wave Pick List",
            "doc_type": "Pick List",
            "html": wave_pick_html,
        },
        {
            "name": "Barcode Delivery Label",
            "doc_type": "Delivery Note",
            "html": delivery_label_html,
        }, {"name": "Barcode GRN Slip", "doc_type": "Purchase Receipt", "html": grn_slip_html},
            {"name": "Item Barcode Label", "doc_type": "Purchase Receipt", "html": item_barcode_html},
        {"name": "Bin Barcode Label", "doc_type": "Warehouse", "html": bin_barcode_html},
    ]

    for fmt in formats:
        if frappe.db.exists("Print Format", fmt["name"]):
            pf = frappe.get_doc("Print Format", fmt["name"])
        else:
            pf = frappe.new_doc("Print Format")
            pf.name = fmt["name"]
        pf.doc_type = fmt["doc_type"]
        pf.module = "Warehouse Barcode"
        pf.custom_format = 1
        pf.print_format_type = "Jinja"
        pf.standard = "No"
        pf.html = fmt["html"]
        pf.save(ignore_permissions=True)


    frappe.db.commit()
