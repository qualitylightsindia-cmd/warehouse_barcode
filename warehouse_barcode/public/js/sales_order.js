frappe.ui.form.on("Sales Order", {
	refresh(frm) {
		if (frm.doc.docstatus !== 1) return;
		if (["Closed", "Cancelled"].includes(frm.doc.status)) return;

		const status_colors = {
			"Pending": { bg: "#f59e0b", text: "#ffffff", indicator: "orange" },
			"Ready to Deliver": { bg: "#10b981", text: "#ffffff", indicator: "green" },
			"Picking": { bg: "#3b82f6", text: "#ffffff", indicator: "blue" },
			"Packed": { bg: "#6366f1", text: "#ffffff", indicator: "purple" },
			"Dispatched": { bg: "#0891b2", text: "#ffffff", indicator: "cyan" },
			"Delivered": { bg: "#15803d", text: "#ffffff", indicator: "green" },
		};

		const current = frm.doc.custom_fulfillment_status || "Pending";
		const cfg = status_colors[current] || status_colors["Pending"];
		frm.page.set_indicator(__("Fulfillment: {0}", [current]), cfg.indicator);

		// Quick primary toggle button
		if (current === "Pending") {
			const readyBtn = frm.add_custom_button(__("Ready for Delivery"), () => {
				frappe.call({
					method: "warehouse_barcode.warehouse_barcode.api.toggle_ready_for_delivery",
					args: { sales_order: frm.doc.name },
					freeze: true,
					freeze_message: __("Updating Ready for Delivery..."),
					callback(r) {
						if (!r.exc) {
							frappe.show_alert({
								message: __("Ready for Delivery turned ON."),
								indicator: "green",
							});
							frm.reload_doc();
						}
					},
				});
			});
			readyBtn.css({ "background-color": "#10b981", "color": "#ffffff", "border-color": "#10b981", "font-weight": "600" });
		} else if (current === "Ready to Deliver") {
			const offBtn = frm.add_custom_button(__("Turn Off Ready for Delivery"), () => {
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
			offBtn.css({ "background-color": "#f59e0b", "color": "#ffffff", "border-color": "#f59e0b", "font-weight": "600" });
		} else if (current === "Packed" || current === "Dispatched") {
			const delBtn = frm.add_custom_button(__("Mark as Delivered"), () => {
				frappe.call({
					method: "warehouse_barcode.warehouse_barcode.api.mark_as_delivered",
					args: { sales_order: frm.doc.name },
					freeze: true,
					freeze_message: __("Marking as Delivered..."),
					callback(r) {
						if (!r.exc) {
							frappe.show_alert({
								message: __("Order marked as Delivered."),
								indicator: "green",
							});
							frm.reload_doc();
						}
					},
				});
			});
			delBtn.css({ "background-color": "#15803d", "color": "#ffffff", "border-color": "#15803d", "font-weight": "600" });
		}

		// Color-coded Fulfillment Status dropdown button at the top toolbar
		const statuses = ["Pending", "Ready to Deliver", "Picking", "Packed", "Dispatched", "Delivered"];
		const groupLabel = __("Fulfillment: {0}", [current]);
		statuses.forEach((st) => {
			if (st === current) return;
			frm.add_custom_button(
				__(st),
				() => {
					frappe.call({
						method: "warehouse_barcode.warehouse_barcode.api.set_fulfillment_status",
						args: { sales_order: frm.doc.name, status: st },
						freeze: true,
						freeze_message: __("Changing status to {0}...", [st]),
						callback(r) {
							if (!r.exc) {
								frappe.show_alert({
									message: __("Fulfillment status updated to {0}", [st]),
									indicator: (status_colors[st] && status_colors[st].indicator) || "blue",
								});
								frm.reload_doc();
							}
						},
					});
				},
				groupLabel
			);
		});

		setTimeout(() => {
			const groupBtn = frm.page.inner_toolbar.find(`.inner-group-button[data-label="${encodeURIComponent(groupLabel)}"] > button, .inner-group-button button:contains("${groupLabel}")`);
			if (groupBtn.length) {
				groupBtn.css({
					"background-color": cfg.bg,
					"color": cfg.text,
					"border-color": cfg.bg,
					"font-weight": "700",
				});
			}
		}, 50);
	},
});
