app_name = "warehouse_barcode"
app_title = "Warehouse Barcode"
app_publisher = "Warehouse Team"
app_description = "Pick Pack Dispatch Barcode App"
app_email = "admin@example.com"
app_license = "MIT"

add_to_apps_screen = [
	{
		"name": "warehouse_barcode",
		"logo": "/assets/warehouse_barcode/images/warehouse_barcode_icon.png",
		"title": "Warehouse Barcode",
		"route": "/desk/warehouse-barcode/barcode-scanner",
	}
]

doctype_js = {
	"Sales Order": "public/js/sales_order.js",
}

after_install = "warehouse_barcode.setup.after_install"
after_migrate = "warehouse_barcode.setup.after_install"
