frappe.ui.form.on("Sales Order", {
	refresh(frm) {
		if (frm.doc.docstatus !== 1) return;
		if (["Closed", "Cancelled", "Completed"].includes(frm.doc.status)) return;

		const fulfillment_status = frm.doc.custom_fulfillment_status || "Pending";

		if (fulfillment_status === "Pending") {
			frm.page.set_indicator(__("Fulfillment: Pending"), "orange");
			const btn = frm.add_custom_button(__("Ready for Delivery"), () => {
				frappe.call({
					method: "warehouse_barcode.warehouse_barcode.api.toggle_ready_for_delivery",
					args: { sales_order: frm.doc.name },
					freeze: true,
					freeze_message: __("Updating Ready for Delivery..."),
					callback(r) {
						if (!r.exc) {
							frappe.show_alert({
								message: __("Ready for Delivery turned ON. Order is now available in Barcode App."),
								indicator: "green",
							});
							frm.reload_doc();
						}
					},
				});
			});
			btn.addClass("btn-primary");
		} else if (fulfillment_status === "Ready to Deliver") {
			frm.page.set_indicator(__("Fulfillment: Ready to Deliver"), "green");
			frm.add_custom_button(__("Turn Off Ready for Delivery"), () => {
				frappe.call({
					method: "warehouse_barcode.warehouse_barcode.api.toggle_ready_for_delivery",
					args: { sales_order: frm.doc.name },
					freeze: true,
					freeze_message: __("Turning off Ready for Delivery..."),
					callback(r) {
						if (!r.exc) {
							frappe.show_alert({
								message: __("Ready for Delivery turned OFF."),
								indicator: "orange",
							});
							frm.reload_doc();
						}
					},
				});
			});
		} else {
			frm.page.set_indicator(__("Fulfillment: {0}", [fulfillment_status]), "blue");
		}
	},
});
