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
            },
            {"fieldname": "custom_ready_at", "label": "Ready At", "fieldtype": "Datetime", "read_only": 1, "allow_on_submit": 1},
            {"fieldname": "custom_picking_at", "label": "Picking At", "fieldtype": "Datetime", "read_only": 1, "allow_on_submit": 1},
            {"fieldname": "custom_packed_at", "label": "Packed At", "fieldtype": "Datetime", "read_only": 1, "allow_on_submit": 1},
            {"fieldname": "custom_dispatched_at", "label": "Dispatched At", "fieldtype": "Datetime", "read_only": 1, "allow_on_submit": 1},
            {"fieldname": "custom_delivered_at", "label": "Delivered At", "fieldtype": "Datetime", "read_only": 1, "allow_on_submit": 1},
        ],
        "Warehouse": [
            {
                "fieldname": "custom_zone",
                "label": "Zone",
                "fieldtype": "Data",
                "insert_after": "warehouse_name",
            },
            {"fieldname": "custom_zone_order", "label": "Zone Walk Sequence", "fieldtype": "Int", "default": "10", "insert_after": "custom_zone"},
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
        {
            "fieldname": "custom_courier_name",
            "label": "Courier Name",
            "fieldtype": "Data",
            "insert_after": "custom_packed_by",
            "allow_on_submit": 1,
        },
        {
            "fieldname": "custom_awb_no",
            "label": "AWB / Docket No",
            "fieldtype": "Data",
            "insert_after": "custom_courier_name",
            "allow_on_submit": 1,
        },
            {"fieldname": "custom_box_count", "label": "Total Boxes", "fieldtype": "Int", "default": "1", "allow_on_submit": 1},
            {"fieldname": "custom_total_weight", "label": "Total Weight (kg)", "fieldtype": "Float", "allow_on_submit": 1},
            {"fieldname": "custom_cod_collected", "label": "COD Collected", "fieldtype": "Check", "allow_on_submit": 1},
            {"fieldname": "custom_return_condition", "label": "Return Condition", "fieldtype": "Select", "options": "Good - Restock\nRefurbish\nDamaged - Scrap", "allow_on_submit": 1},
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
        </div>        <div style="text-align:center;"><svg id="pl-header-barcode" style="height:60px; display:block; margin:0 auto;"></svg><div style="font-size:9pt; font-weight:700; margin-top:2px;">{{ doc.name }}</div></div>
        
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
            <tr> {% set sku = frappe.db.get_value("Item Barcode", {"parent": row.item_code}, "barcode") or "-" %}
                <td>{{ loop.index }}</td>
                <td>{{ row.custom_zone or "" }}</td>
                <td>{{ row.warehouse or "" }}</td>
                <td>
                    {% set item_img = frappe.db.get_value("Item", row.item_code, "image") %}{% if item_img %}<img src="{{ item_img }}" style="width:28px;height:28px;object-fit:cover;border-radius:4px;border:1px solid #cbd5e1;vertical-align:middle;margin-right:5px;">{% endif %}<strong>{{ row.item_code }}</strong>
                    {% if row.item_name and row.item_name != row.item_code %}
                    <div style="font-size:7.5pt; color:#444;">{{ row.item_name }}</div>
                    {% endif %}<div style="font-size:7.5pt; color:#555;">SKU / Barcode: {{ sku }}</div>
                </td>
                <td style="text-align:right; white-space:nowrap;">{{ row.qty }} {{ row.uom or "" }}</td>
                <td>{{ row.sales_order or "" }}</td>
                <td class="wpl-chk">[ ]</td>
            </tr>
            {% endfor %}
        </tbody>
    </table><script>(function(){var code="{{ doc.name | e }}";var svg=document.getElementById("pl-header-barcode");if(!svg||!code)return;if(typeof JsBarcode==="function"){try{JsBarcode(svg,code,{format:"CODE128",height:60,width:2,displayValue:false,margin:0});return;}catch(e){}}var P=["11011001100","11001101100","11001100110","10010011000","10010001100","10001001100","10011001000","10011000100","10001100100","11001001000","11001000100","11000100100","10110011100","10011011100","10011001110","10111001100","10011101100","10011100110","11001110010","11001011100","11001001110","11011100100","11001110100","11101101110","11101001100","11100101100","11100100110","11101100100","11100110100","11100110010","11011011000","11011000110","11000110110","10100011000","10001011000","10001000110","10110001000","10001101000","10001100010","11010001000","11000101000","11000100010","10110111000","10110001110","10001101110","10111011000","10111000110","10001110110","11101110110","11010001110","11000101110","11011101000","11011100010","11011101110","11101011000","11101000110","11100010110","11101101000","11101100010","11100011010","11101111010","11001000010","11110001010","10100110000","10100001100","10010110000","10010000110","10000101100","10000100110","10110010000","10110000100","10011010000","10011000010","10000110100","10000110010","11000010010","11001010000","11110111010","11000010100","10001111010","10100111100","10010111100","10010011110","10111100100","10011110100","10011110010","11110100100","11110010100","11110010010","11011011110","11011110110","11110110110","10101111000","10100011110","10001011110","10111101000","10111100010","11110101000","11110100010","10111011110","10111101110","11101011110","11110101110","11010000100","11010010000","11010011100","1100011101011"];var codes=[104],sum=104;for(var i=0;i<code.length;i++){var v=code.charCodeAt(i)-32;if(v<0||v>95)v=0;codes.push(v);sum+=v*(i+1);}codes.push(sum%103);codes.push(106);var bits=codes.map(function(c){return P[c];}).join("");var w=2,h=60,x=0,rects=[];for(var j=0;j<bits.length;j++){if(bits[j]==="1")rects.push('<rect x="'+(x*w)+'" y="0" width="'+w+'" height="'+h+'" fill="#000"/>');x++;}svg.setAttribute("viewBox","0 0 "+(bits.length*w)+" "+h);svg.setAttribute("width",Math.min(260,bits.length*w));svg.setAttribute("height",h);svg.innerHTML=rects.join("");})();</script>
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
            <div class="bdl-trk">{{ doc.custom_tracking_id or doc.name }}</div> <svg id="dn-header-barcode" style="height:50px; display:block; margin-top:4px;"></svg>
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
            {% for item in doc.items %} {% set sku = frappe.db.get_value("Item Barcode", {"parent": item.item_code}, "barcode") or "-" %}
            <tr>
                <td>{{ loop.index }}</td>
                <td>
                    <strong>{{ item.item_code }}</strong>
                    {% if item.item_name and item.item_name != item.item_code %}
                    <div style="font-size:7.5pt; color:#444;">{{ item.item_name }}</div>
                    {% endif %}<div style="font-size:7.5pt; color:#555;">SKU / Barcode: {{ sku }}</div>
                </td>
                <td style="text-align:right; white-space:nowrap;">{{ item.qty }} {{ item.uom or "" }}</td>
            </tr>
            {% endfor %}
        </tbody>
    </table>
    <div class="bdl-ftr">
        <div><strong>Delivery Mode:</strong> {{ doc.custom_delivery_mode or "-" }}</div>
        <div><strong>Driver:</strong> {{ doc.custom_delivery_man or "-" }}</div
        {% if doc.custom_courier_name or doc.custom_awb_no %}<div><strong>Courier:</strong> {{ doc.custom_courier_name or "-" }} | <strong>AWB:</strong> {{ doc.custom_awb_no or "-" }}</div>{% endif %}>
        <div><strong>Packed / Handled By:</strong> {{ staff_name or "-" }}</div>
        <div>Boxes: {{ doc.custom_box_count or 1 }}{% if doc.custom_total_weight %} | Weight: {{ doc.custom_total_weight }} kg{% endif %}{% if doc.custom_cod_collected %} | <b>COD COLLECTED</b>{% endif %}</div>
    </div>
<script>(function(){var code="{{ (doc.custom_tracking_id or doc.name) | e }}";var svg=document.getElementById("dn-header-barcode");if(!svg||!code)return;if(typeof JsBarcode==="function"){try{JsBarcode(svg,code,{format:"CODE128",height:50,width:2,displayValue:false,margin:0});return;}catch(e){}}var P=["11011001100","11001101100","11001100110","10010011000","10010001100","10001001100","10011001000","10011000100","10001100100","11001001000","11001000100","11000100100","10110011100","10011011100","10011001110","10111001100","10011101100","10011100110","11001110010","11001011100","11001001110","11011100100","11001110100","11101101110","11101001100","11100101100","11100100110","11101100100","11100110100","11100110010","11011011000","11011000110","11000110110","10100011000","10001011000","10001000110","10110001000","10001101000","10001100010","11010001000","11000101000","11000100010","10110111000","10110001110","10001101110","10111011000","10111000110","10001110110","11101110110","11010001110","11000101110","11011101000","11011100010","11011101110","11101011000","11101000110","11100010110","11101101000","11101100010","11100011010","11101111010","11001000010","11110001010","10100110000","10100001100","10010110000","10010000110","10000101100","10000100110","10110010000","10110000100","10011010000","10011000010","10000110100","10000110010","11000010010","11001010000","11110111010","11000010100","10001111010","10100111100","10010111100","10010011110","10111100100","10011110100","10011110010","11110100100","11110010100","11110010010","11011011110","11011110110","11110110110","10101111000","10100011110","10001011110","10111101000","10111100010","11110101000","11110100010","10111011110","10111101110","11101011110","11110101110","11010000100","11010010000","11010011100","1100011101011"];var codes=[104],sum=104;for(var i=0;i<code.length;i++){var v=code.charCodeAt(i)-32;if(v<0||v>95)v=0;codes.push(v);sum+=v*(i+1);}codes.push(sum%103);codes.push(106);var bits=codes.map(function(c){return P[c];}).join("");var w=2,h=50,x=0,rects=[];for(var j=0;j<bits.length;j++){if(bits[j]==="1")rects.push('<rect x="'+(x*w)+'" y="0" width="'+w+'" height="'+h+'" fill="#000"/>');x++;}svg.setAttribute("viewBox","0 0 "+(bits.length*w)+" "+h);svg.setAttribute("width",Math.min(260,bits.length*w));svg.setAttribute("height",h);svg.innerHTML=rects.join("");})();</script></d</div>"""
    grn_slip_html = """<style>
    @page { size: A5 portrait; margin: 6mm; } .grn { font-family: Arial, sans-serif; font-size: 9pt; line-height: 1.3; } .grn table { width: 100%; border-collapse: collapse; margin-top: 6px; } .grn th, .grn td { border: 1px solid #333; padding: 3px 4px; text-align: left; }</style>
    <div class="grn"><h3 style="margin:0 0 4px 0;">RECEIPT & PUT-AWAY SLIP</h3><div style="margin:4px 0;"><svg id="grn-header-barcode" style="height:50px; display:block;"></svg></div>
    <div><strong>PR:</strong> {{ doc.name }} | <strong>PO Ref:</strong> {{ doc.items[0].purchase_order if doc.items else "-" }}</div>
    <div><strong>Date:</strong> {{ frappe.utils.formatdate(doc.posting_date) }} | <strong>Supplier:</strong> {{ doc.supplier_name or doc.supplier }}</div>
    <table><thead><tr><th>#</th><th>Item</th><th>Qty</th><th>Warehouse</th></tr></thead><tbody>{% for row in doc.items %}<tr><td>{{ loop.index }}</td>{% set sku = frappe.db.get_value("Item Barcode", {"parent": row.item_code}, "barcode") or "-" %}{% set item_img = frappe.db.get_value("Item", row.item_code, "image") %}<td>{% if item_img %}<img src="{{ item_img }}" style="width:28px;height:28px;object-fit:cover;border-radius:4px;border:1px solid #cbd5e1;vertical-align:middle;margin-right:5px;">{% endif %}{{ row.item_code }}{% if row.item_name and row.item_name != row.item_code %} - {{ row.item_name }}{% endif %}<div style="font-size:7.5pt; color:#555;">SKU / Barcode: {{ sku }}</div></td><td>{{ row.qty }} {{ row.uom or "" }}</td><td>{{ row.warehouse or "" }}</td></tr>{% endfor %}</tbody></table>
    <div style="margin-top:6px;">Handled / Verified By: {{ doc.custom_handled_by or doc.owner }}</div><script>(function(){var code="{{ doc.name | e }}";var svg=document.getElementById("grn-header-barcode");if(!svg||!code)return;if(typeof JsBarcode==="function"){try{JsBarcode(svg,code,{format:"CODE128",height:50,width:2,displayValue:false,margin:0});return;}catch(e){}}var P=["11011001100","11001101100","11001100110","10010011000","10010001100","10001001100","10011001000","10011000100","10001100100","11001001000","11001000100","11000100100","10110011100","10011011100","10011001110","10111001100","10011101100","10011100110","11001110010","11001011100","11001001110","11011100100","11001110100","11101101110","11101001100","11100101100","11100100110","11101100100","11100110100","11100110010","11011011000","11011000110","11000110110","10100011000","10001011000","10001000110","10110001000","10001101000","10001100010","11010001000","11000101000","11000100010","10110111000","10110001110","10001101110","10111011000","10111000110","10001110110","11101110110","11010001110","11000101110","11011101000","11011100010","11011101110","11101011000","11101000110","11100010110","11101101000","11101100010","11100011010","11101111010","11001000010","11110001010","10100110000","10100001100","10010110000","10010000110","10000101100","10000100110","10110010000","10110000100","10011010000","10011000010","10000110100","10000110010","11000010010","11001010000","11110111010","11000010100","10001111010","10100111100","10010111100","10010011110","10111100100","10011110100","10011110010","11110100100","11110010100","11110010010","11011011110","11011110110","11110110110","10101111000","10100011110","10001011110","10111101000","10111100010","11110101000","11110100010","10111011110","10111101110","11101011110","11110101110","11010000100","11010010000","11010011100","1100011101011"];var codes=[104],sum=104;for(var i=0;i<code.length;i++){var v=code.charCodeAt(i)-32;if(v<0||v>95)v=0;codes.push(v);sum+=v*(i+1);}codes.push(sum%103);codes.push(106);var bits=codes.map(function(c){return P[c];}).join("");var w=2,h=50,x=0,rects=[];for(var j=0;j<bits.length;j++){if(bits[j]==="1")rects.push('<rect x="'+(x*w)+'" y="0" width="'+w+'" height="'+h+'" fill="#000"/>');x++;}svg.setAttribute("viewBox","0 0 "+(bits.length*w)+" "+h);svg.setAttribute("width",Math.min(260,bits.length*w));svg.setAttribute("height",h);svg.innerHTML=rects.join("");})();</script>"""
    item_barcode_html = """<style>
    @page { size: A5 portrait; margin: 6mm; } .ibl { font-family: Arial, sans-serif; font-size: 9pt; } .ibl-card { border: 1px solid #333; padding: 6px; margin-bottom: 6px; page-break-inside: avoid; } .ibl-bc { font-family: monospace; font-size: 14pt; letter-spacing: 2px; border: 1px dashed #333; padding: 4px; margin-top: 4px; text-align: center; }</style>
    <div class="ibl">{% for row in doc.items %}{% set sku = frappe.db.get_value("Item Barcode", {"parent": row.item_code}, "barcode") or "-" %}<div class="ibl-card"><div><strong>{{ row.item_code }}</strong> - {{ row.item_name }}</div><div>Qty: {{ row.qty }} {{ row.uom or "" }}</div><div style="font-size:7.5pt; color:#555;">SKU / Barcode: {{ sku }}</div><div class="ibl-bc"><svg class="item-sku-barcode" data-code="{{ sku if sku != '-' else row.item_code }}" style="height:48px; display:block; margin:0 auto;"></svg><div style="font-size:8pt; font-weight:700; letter-spacing:0; margin-top:2px;">{{ sku if sku != '-' else row.item_code }}</div></div></div>{% endfor %}<script>(function(){var P=["11011001100","11001101100","11001100110","10010011000","10010001100","10001001100","10011001000","10011000100","10001100100","11001001000","11001000100","11000100100","10110011100","10011011100","10011001110","10111001100","10011101100","10011100110","11001110010","11001011100","11001001110","11011100100","11001110100","11101101110","11101001100","11100101100","11100100110","11101100100","11100110100","11100110010","11011011000","11011000110","11000110110","10100011000","10001011000","10001000110","10110001000","10001101000","10001100010","11010001000","11000101000","11000100010","10110111000","10110001110","10001101110","10111011000","10111000110","10001110110","11101110110","11010001110","11000101110","11011101000","11011100010","11011101110","11101011000","11101000110","11100010110","11101101000","11101100010","11100011010","11101111010","11001000010","11110001010","10100110000","10100001100","10010110000","10010000110","10000101100","10000100110","10110010000","10110000100","10011010000","10011000010","10000110100","10000110010","11000010010","11001010000","11110111010","11000010100","10001111010","10100111100","10010111100","10010011110","10111100100","10011110100","10011110010","11110100100","11110010100","11110010010","11011011110","11011110110","11110110110","10101111000","10100011110","10001011110","10111101000","10111100010","11110101000","11110100010","10111011110","10111101110","11101011110","11110101110","11010000100","11010010000","11010011100","1100011101011"];document.querySelectorAll(".item-sku-barcode").forEach(function(svg){var code=svg.getAttribute("data-code");if(!code)return;if(typeof JsBarcode==="function"){try{JsBarcode(svg,code,{format:"CODE128",height:48,width:2,displayValue:false,margin:0});return;}catch(e){}}var codes=[104],sum=104;for(var i=0;i<code.length;i++){var v=code.charCodeAt(i)-32;if(v<0||v>95)v=0;codes.push(v);sum+=v*(i+1);}codes.push(sum%103);codes.push(106);var bits=codes.map(function(c){return P[c];}).join("");var w=2,h=48,x=0,rects=[];for(var j=0;j<bits.length;j++){if(bits[j]==="1")rects.push('<rect x="'+(x*w)+'" y="0" width="'+w+'" height="'+h+'" fill="#000"/>');x++;}svg.setAttribute("viewBox","0 0 "+(bits.length*w)+" "+h);svg.setAttribute("width",Math.min(260,bits.length*w));svg.setAttribute("height",h);svg.innerHTML=rects.join("");});})();</script>"""
    bin_barcode_html = """<style>
    @page { size: A5 portrait; margin: 6mm; } .bin { font-family: Arial, sans-serif; border: 2px solid #000; padding: 10px; } .bin-bc { font-family: monospace; font-size: 16pt; font-weight: bold; letter-spacing: 2px; border: 2px dashed #000; padding: 8px; margin-top: 8px; text-align: center; }</style>
    <div class="bin"><div style="font-size:13pt; font-weight:bold;">{{ doc.warehouse_name or doc.name }}</div><div>Zone: {{ doc.custom_zone or "ZZZ" }}</div><div>Company: {{ doc.company or "" }}</div><div class="bin-bc"><svg id="bin-header-barcode" style="height:60px; display:block; margin:0 auto 4px auto;"></svg>{{ doc.name }}</div><script>(function(){var code="{{ doc.name | e }}";var svg=document.getElementById("bin-header-barcode");if(!svg||!code)return;if(typeof JsBarcode==="function"){try{JsBarcode(svg,code,{format:"CODE128",height:60,width:2,displayValue:false,margin:0});return;}catch(e){}}var P=["11011001100","11001101100","11001100110","10010011000","10010001100","10001001100","10011001000","10011000100","10001100100","11001001000","11001000100","11000100100","10110011100","10011011100","10011001110","10111001100","10011101100","10011100110","11001110010","11001011100","11001001110","11011100100","11001110100","11101101110","11101001100","11100101100","11100100110","11101100100","11100110100","11100110010","11011011000","11011000110","11000110110","10100011000","10001011000","10001000110","10110001000","10001101000","10001100010","11010001000","11000101000","11000100010","10110111000","10110001110","10001101110","10111011000","10111000110","10001110110","11101110110","11010001110","11000101110","11011101000","11011100010","11011101110","11101011000","11101000110","11100010110","11101101000","11101100010","11100011010","11101111010","11001000010","11110001010","10100110000","10100001100","10010110000","10010000110","10000101100","10000100110","10110010000","10110000100","10011010000","10011000010","10000110100","10000110010","11000010010","11001010000","11110111010","11000010100","10001111010","10100111100","10010111100","10010011110","10111100100","10011110100","10011110010","11110100100","11110010100","11110010010","11011011110","11011110110","11110110110","10101111000","10100011110","10001011110","10111101000","10111100010","11110101000","11110100010","10111011110","10111101110","11101011110","11110101110","11010000100","11010010000","11010011100","1100011101011"];var codes=[104],sum=104;for(var i=0;i<code.length;i++){var v=code.charCodeAt(i)-32;if(v<0||v>95)v=0;codes.push(v);sum+=v*(i+1);}codes.push(sum%103);codes.push(106);var bits=codes.map(function(c){return P[c];}).join("");var w=2,h=60,x=0,rects=[];for(var j=0;j<bits.length;j++){if(bits[j]==="1")rects.push('<rect x="'+(x*w)+'" y="0" width="'+w+'" height="'+h+'" fill="#000"/>');x++;}svg.setAttribute("viewBox","0 0 "+(bits.length*w)+" "+h);svg.setAttribute("width",Math.min(260,bits.length*w));svg.setAttribute("height",h);svg.innerHTML=rects.join("");})();</script></div>"""
    dispatch_label_4x6_html = """<style>
@page { size: 4in 6in; margin: 4mm; }
.dl46 { font-family: Arial, sans-serif; font-size: 9pt; color: #111; }
.dl46-hdr { display: flex; justify-content: space-between; border-bottom: 2px solid #111; padding-bottom: 4px; margin-bottom: 6px; }
.dl46-bc { text-align: center; border: 1px solid #333; padding: 6px 4px; margin-bottom: 6px; }
.dl46-tbl { width: 100%; border-collapse: collapse; font-size: 8pt; margin-bottom: 6px; }
.dl46-tbl th, .dl46-tbl td { border: 1px solid #ccc; padding: 3px 4px; text-align: left; }
.dl46-ftr { font-size: 8pt; border-top: 1px solid #333; padding-top: 4px; }
</style>
<div class="dl46">
    <div class="dl46-hdr"><div><strong>DISPATCH LABEL</strong><br>{{ doc.name }}</div><div style="text-align:right;">{{ doc.posting_date }}</div></div>
    <div class="dl46-bc"><svg id="dl46-svg"></svg><div style="font-family:monospace;font-size:9pt;margin-top:2px;">{{ doc.custom_tracking_id or doc.name }}</div></div>
    <div style="margin-bottom:6px;"><strong>Customer:</strong> {{ doc.customer_name or doc.customer }}</div>
    <table class="dl46-tbl"><thead><tr><th>Item</th><th>SKU</th><th>Qty</th></tr></thead><tbody>{% for row in doc.items %}{% set sku = frappe.db.get_value("Item Barcode", {"parent": row.item_code}, "barcode") or "-" %}<tr><td>{{ row.item_name }}</td><td>{{ sku }}</td><td>{{ row.qty }}</td></tr>{% endfor %}</tbody></table>
    <div class="dl46-ftr">
        <div><strong>Delivery Mode:</strong> {{ doc.custom_delivery_mode or "-" }}</div>
        <div><strong>Driver:</strong> {{ doc.custom_delivery_man or "-" }}</div>
        {% if doc.custom_courier_name or doc.custom_awb_no %}<div><strong>Courier:</strong> {{ doc.custom_courier_name or "-" }} | <strong>AWB:</strong> {{ doc.custom_awb_no or "-" }}</div>{% endif %}
        <div><strong>Packed / Handled By:</strong> {{ doc.custom_packed_by or doc.owner }}</div>
        <div>Boxes: {{ doc.custom_box_count or 1 }}{% if doc.custom_total_weight %} | Weight: {{ doc.custom_total_weight }} kg{% endif %}{% if doc.custom_cod_collected %} | <b>COD COLLECTED</b>{% endif %}</div>
    </div>
</div>
<script>(function(){var code="{{ (doc.custom_tracking_id or doc.name) | e }}";var svg=document.getElementById("dl46-svg");if(!svg||!code)return;var P=["11011001100","11001101100","11001100110","10010011000","10010001100","10001001100","10011001000","10011000100","10001100100","11001001000","11001000100","11000100100","10110011100","10011011100","10011001110","10111001100","10011101100","10011100110","11001110010","11001011100","11001001110","11011100100","11001110100","11101101110","11101001100","11100101100","11100100110","11101100100","11100110100","11100110010","11011011000","11011000110","11000110110","10100011000","10001011000","10001000110","10110001000","10001101000","10001100010","11010001000","11000101000","11000100010","10110111000","10110001110","10001101110","10111011000","10111000110","10001110110","11101110110","11010001110","11000101110","11011101000","11011100010","11011101110","11101011000","11101000110","11100010110","11101101000","11101100010","11100011010","11101111010","11001000010","11110001010","10100110000","10100001100","10010110000","10010000110","10000101100","10000100110","10110010000","10110000100","10011010000","10011000010","10000110100","10000110010","11000010010","11001010000","11110111010","11000010100","10001111010","10100111100","10010111100","10010011110","10111100100","10011110100","10011110010","11110100100","11110010100","11110010010","11011011110","11011110110","11110110110","10101111000","10100011110","10001011110","10111101000","10111100010","11110101000","11110100010","10111011110","10111101110","11101011110","11110101110","11010000100","11010010000","11010011100","1100011101011"];var codes=[104],sum=104;for(var i=0;i<code.length;i++){var v=code.charCodeAt(i)-32;if(v<0||v>95)v=0;codes.push(v);sum+=v*(i+1);}codes.push(sum%103);codes.push(106);var bits=codes.map(function(c){return P[c];}).join("");var w=2,h=55,x=0,rects=[];for(var j=0;j<bits.length;j++){if(bits[j]==="1")rects.push('<rect x="'+(x*w)+'" y="0" width="'+w+'" height="'+h+'" fill="#000"/>');x++;}svg.setAttribute("viewBox","0 0 "+(bits.length*w)+" "+h);svg.setAttribute("width",Math.min(280,bits.length*w));svg.setAttribute("height",h);svg.innerHTML=rects.join("");})();</script>"""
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
        {"name": "Dispatch Label 4x6", "doc_type": "Delivery Note", "html": dispatch_label_4x6_html},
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
