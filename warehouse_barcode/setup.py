import json
import frappe
from frappe.custom.doctype.custom_field.custom_field import create_custom_fields


def after_install():
    setup_custom_fields()
    setup_workspace()


def setup_custom_fields():
    custom_fields = {
        "Sales Order": [
            {
                "fieldname": "custom_fulfillment_status",
                "label": "Fulfillment Status",
                "fieldtype": "Select",
                "options": "Pending\nReady to Deliver\nPicking\nPacked\nDispatched",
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
        ],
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

    frappe.db.commit()
