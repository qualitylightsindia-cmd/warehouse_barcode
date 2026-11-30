frappe.pages['barcode-scanner'].on_page_load = function(wrapper) {
    let page = frappe.ui.make_app_page({
        parent: wrapper,
        title: 'Warehouse Hub',
        single_column: true
    });
    $(wrapper).find('.page-head').hide();
    new ColorfulBarcodeApp(page);
};

class ColorfulBarcodeApp {
    constructor(page) {
        this.page = page;
        this.tab = 'create_pick';
        this.selected_orders = new Set();
        this.pack_state = null;
        this.active_order_idx = 0;
        this.report_range = 'today';
        this.report_search = '';
        this.last_report_data = null;

        this.inject_styles();
        this.setup_layout();
        this.bind_scanner();
        this.render_create_pick();
    }

    get_zone_badge(zone) {
        const z = (zone || '').toUpperCase();
        if (z.includes('A')) return 'background:#e0e7ff; color:#3730a3; border:1px solid #c7d2fe;';
        if (z.includes('B')) return 'background:#fef3c7; color:#92400e; border:1px solid #fde68a;';
        if (z.includes('C')) return 'background:#ccfbf1; color:#115e59; border:1px solid #99f6e4;';
        return 'background:#fce7f3; color:#9d174d; border:1px solid #fbcfe8;';
    }

    inject_styles() {
        if ($('#wb-colorful-css').length) return;
        $('head').append(`
            <style id="wb-colorful-css">
                .wb-shell {
                    background: linear-gradient(135deg, #eef2ff 0%, #fdf2f8 50%, #ecfdf5 100%);
                    min-height: calc(100vh - 60px);
                    padding: 18px;
                    font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
                    color: #0f172a;
                }
                .wb-container { max-width: 940px; margin: 0 auto; }
                .wb-hero {
                    background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 55%, #db2777 100%);
                    color: #fff; border-radius: 20px; padding: 18px 22px; margin-bottom: 16px;
                    display: flex; justify-content: space-between; align-items: center;
                    box-shadow: 0 10px 25px rgba(79, 70, 229, 0.28);
                }
                .wb-hero h2 { margin: 0; font-size: 20px; font-weight: 800; }
                .wb-hero p { margin: 2px 0 0 0; font-size: 12px; opacity: 0.9; }
                .wb-live-pill { background: rgba(255,255,255,0.2); padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 700; }
                .wb-nav {
                    display: grid; grid-template-columns: 1fr 1fr 1fr;
                    background: rgba(255, 255, 255, 0.85); padding: 6px; border-radius: 16px;
                    margin-bottom: 16px; gap: 8px; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.05);
                }
                .wb-nav-btn {
                    border: none; background: transparent; padding: 12px 10px; border-radius: 12px;
                    font-weight: 700; font-size: 13px; color: #475569; transition: all 0.2s ease; cursor: pointer;
                }
                .wb-nav-btn.active[data-tab="create_pick"] { background: linear-gradient(135deg, #2563eb, #4f46e5); color: #fff; }
                .wb-nav-btn.active[data-tab="pack_station"] { background: linear-gradient(135deg, #9333ea, #e11d48); color: #fff; }
                .wb-nav-btn.active[data-tab="reports"] { background: linear-gradient(135deg, #059669, #0d9488); color: #fff; }
                .wb-scanner-box {
                    background: #ffffff; border: 2.5px solid #c7d2fe; border-radius: 18px;
                    padding: 10px 14px; display: flex; align-items: center; gap: 12px;
                    box-shadow: 0 8px 20px rgba(79, 70, 229, 0.08); margin-bottom: 18px; transition: all 0.2s;
                }
                .wb-scanner-box.flash-ok { border-color: #10b981 !important; background: #ecfdf5 !important; }
                .wb-scanner-box.flash-err { border-color: #f43f5e !important; background: #fff1f2 !important; }
                .wb-pulse-dot {
                    width: 12px; height: 12px; border-radius: 50%; background: #10b981;
                    animation: wbPulse 1.6s infinite; flex-shrink: 0;
                }
                @keyframes wbPulse {
                    0% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.7); }
                    70% { box-shadow: 0 0 0 10px rgba(16, 185, 129, 0); }
                    100% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0); }
                }
                .wb-input { border: none !important; outline: none !important; box-shadow: none !important; font-size: 16px; font-weight: 600; width: 100%; background: transparent; color: #0f172a; }
                .wb-cam-btn { background: linear-gradient(135deg, #f59e0b, #ea580c); color: #fff; border: none; border-radius: 12px; padding: 10px 16px; font-weight: 700; font-size: 13px; cursor: pointer; }
                .wb-card { background: rgba(255, 255, 255, 0.95); border-radius: 20px; border: 1px solid #fff; padding: 20px; box-shadow: 0 10px 30px rgba(15, 23, 42, 0.06); margin-bottom: 16px; }
                .wb-header-row { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 16px; }
                .wb-title { font-size: 18px; font-weight: 800; margin: 0; color: #1e1b4b; }
                .wb-subtitle { font-size: 13px; color: #64748b; margin: 2px 0 0 0; }
                .wb-kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-bottom: 18px; }
                .wb-kpi { border-radius: 18px; padding: 16px; color: #fff; box-shadow: 0 8px 20px rgba(15, 23, 42, 0.12); }
                .wb-kpi-num { font-size: 28px; font-weight: 900; line-height: 1.1; }
                .wb-kpi-lbl { font-size: 12px; font-weight: 700; opacity: 0.9; margin-top: 4px; text-transform: uppercase; }
                .wb-order-item { display: flex; align-items: center; justify-content: space-between; padding: 14px 16px; border: 2px solid #e2e8f0; border-left: 6px solid #6366f1; border-radius: 14px; margin-bottom: 10px; cursor: pointer; background: #fff; }
                .wb-order-item.selected { border-color: #4f46e5; border-left-color: #ec4899; background: linear-gradient(90deg, #eef2ff 0%, #fdf2f8 100%); }
                .wb-chk { width: 20px; height: 20px; accent-color: #4f46e5; margin-right: 14px; }
                .wb-btn-wave { background: linear-gradient(135deg, #10b981, #059669); color: #fff; border: none; border-radius: 12px; padding: 12px 20px; font-weight: 700; cursor: pointer; }
                .wb-btn-invoice { background: linear-gradient(135deg, #2563eb, #7c3aed); color: #fff; border: none; border-radius: 10px; padding: 9px 14px; font-weight: 700; font-size: 12px; cursor: pointer; }
                .wb-btn-label { background: linear-gradient(135deg, #f59e0b, #d97706); color: #fff; border: none; border-radius: 10px; padding: 9px 14px; font-weight: 700; font-size: 12px; cursor: pointer; }
                .wb-btn-ghost { background: #eef2ff; color: #4338ca; border: none; border-radius: 10px; padding: 8px 14px; font-weight: 700; font-size: 12px; cursor: pointer; }
                .wb-btn-ghost.active-filter { background: #4f46e5; color: #fff; }
                .wb-pills { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
                .wb-pill { padding: 8px 15px; border-radius: 999px; font-size: 13px; font-weight: 700; border: 2px solid #e2e8f0; background: #fff; color: #475569; cursor: pointer; }
                .wb-pill.active { border-color: #7c3aed; background: linear-gradient(135deg, #7c3aed, #db2777); color: #fff; }
                .wb-pill.packed { border-color: #10b981; background: #d1fae5; color: #065f46; }
                .wb-pill.active.packed { background: linear-gradient(135deg, #059669, #10b981); color: #fff; }
                .wb-progress-wrap { height: 10px; background: #e2e8f0; border-radius: 999px; overflow: hidden; margin-bottom: 16px; }
                .wb-progress-fill { height: 100%; background: linear-gradient(90deg, #f59e0b, #ec4899, #6366f1, #10b981); transition: width 0.35s ease; }
                .wb-sku-row { display: flex; align-items: center; justify-content: space-between; padding: 14px 16px; border-radius: 14px; border: 2px solid #e2e8f0; margin-bottom: 10px; background: #fff; }
                .wb-sku-row.verified { border-color: #10b981; background: linear-gradient(90deg, #ecfdf5, #d1fae5); }
                .wb-zone-tag { display: inline-block; font-size: 11px; font-weight: 800; padding: 3px 10px; border-radius: 999px; margin-top: 5px; }
                .wb-qty-pill { font-size: 15px; font-weight: 800; padding: 7px 15px; border-radius: 999px; background: #fde68a; color: #92400e; }
                .wb-sku-row.verified .wb-qty-pill { background: #10b981; color: #fff; }
                .wb-celebrate { background: linear-gradient(135deg, #059669, #10b981, #0d9488); color: #fff; border-radius: 20px; padding: 20px; text-align: center; margin-bottom: 16px; }
                .wb-tracking-box { background: linear-gradient(135deg, #f8fafc, #eef2ff); border: 2px dashed #6366f1; border-radius: 16px; padding: 16px; margin-top: 14px; }
                .wb-rep-table { width: 100%; border-collapse: separate; border-spacing: 0 8px; }
                .wb-rep-table th { font-size: 11px; text-transform: uppercase; color: #64748b; padding: 4px 12px; text-align: left; }
                .wb-rep-table td { background: #f8fafc; padding: 12px; font-size: 13px; border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; }
                .wb-rep-table td:first-child { border-left: 1px solid #e2e8f0; border-radius: 12px 0 0 12px; }
                .wb-rep-table td:last-child { border-right: 1px solid #e2e8f0; border-radius: 0 12px 12px 0; }
            </style>
        `);
    }

    feedback(ok = true) {
        const box = this.page.main.find('#scanner-box');
        box.removeClass('flash-ok flash-err');
        void box[0].offsetWidth;
        box.addClass(ok ? 'flash-ok' : 'flash-err');
        setTimeout(() => box.removeClass('flash-ok flash-err'), 500);
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const osc = ctx.createOscillator();
            osc.type = ok ? 'sine' : 'sawtooth';
            osc.frequency.setValueAtTime(ok ? 980 : 185, ctx.currentTime);
            osc.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + (ok ? 0.11 : 0.32));
        } catch (e) {}
    }

    setup_layout() {
        this.page.main.html(`
            <div class="wb-shell">
                <div class="wb-container">
                    <div class="wb-hero">
                        <div>
                            <h2>⚡ Warehouse Hub</h2>
                            <p>Pick • Scan-to-Verify • In-House & Counter Dispatch • Reports</p>
                        </div>
                        <div class="wb-live-pill">🟢 SCANNER ONLINE</div>
                    </div>

                    <div class="wb-nav">
                        <button class="wb-nav-btn active" data-tab="create_pick">📦 1. Pick Queue</button>
                        <button class="wb-nav-btn" data-tab="pack_station">🏷️ 2. Pack & Handover</button>
                        <button class="wb-nav-btn" data-tab="reports">📊 3. Reports</button>
                    </div>

                    <div class="wb-scanner-box" id="scanner-box">
                        <div class="wb-pulse-dot"></div>
                        <input type="text" id="scanner-input" class="wb-input"
                            placeholder="Scan Pick List (PL-...) or Item Barcode..." autofocus />
                        <button class="wb-cam-btn" id="btn-cam">📷 Scan</button>
                    </div>

                    <div id="workspace"></div>
                </div>
            </div>
        `);

        this.page.main.find('.wb-nav-btn').on('click', (e) => {
            this.page.main.find('.wb-nav-btn').removeClass('active');
            $(e.currentTarget).addClass('active');
            this.tab = $(e.currentTarget).data('tab');
            if (this.tab === 'create_pick') this.render_create_pick();
            else if (this.tab === 'pack_station') this.render_pack_station();
            else this.render_reports();
        });

        this.page.main.find('#btn-cam').on('click', () => {
            new frappe.ui.Scanner({
                dialog: true, multiple: true,
                on_scan: (d) => { if (d && d.decodedText) this.on_barcode(d.decodedText); }
            });
        });
    }

    bind_scanner() {
        const input = this.page.main.find('#scanner-input');
        input.on('keypress', (e) => {
            if (e.which === 13) {
                e.preventDefault();
                const val = input.val().trim();
                input.val('');
                if (val) this.on_barcode(val);
            }
        });
        $(document).on('click', (e) => {
            if (!$(e.target).is('input, select, button, a, label')) input.focus();
        });
    }

    render_create_pick() {
        const ws = this.page.main.find('#workspace');
        this.selected_orders.clear();
        ws.html(`<div class="wb-card text-center text-muted py-5">Loading ready orders...</div>`);

        frappe.call({
            method: 'warehouse_barcode.warehouse_barcode.api.get_ready_orders',
            callback: (r) => {
                const orders = r.message || [];
                if (!orders.length) {
                    ws.html(`
                        <div class="wb-card text-center py-5">
                            <div style="font-size:42px; margin-bottom:8px;">🌈</div>
                            <h4 class="wb-title">All Orders Dispatched!</h4>
                            <p class="wb-subtitle">No Sales Orders waiting in "Ready to Deliver".</p>
                        </div>
                    `);
                    return;
                }

                let cards = orders.map(o => `
                    <div class="wb-order-item" data-so="${o.name}">
                        <div style="display:flex; align-items:center;">
                            <input type="checkbox" class="wb-chk so-chk" value="${o.name}">
                            <div>
                                <div style="font-weight:800; font-size:15px; color:#1e1b4b;">${o.name}</div>
                                <div style="font-size:13px; color:#64748b;">${o.customer_name} • <span style="color:#4f46e5; font-weight:700;">${o.total_qty} pcs</span></div>
                            </div>
                        </div>
                        <button class="wb-btn-ghost single-pick-btn" data-so="${o.name}">Single Pick →</button>
                    </div>
                `).join('');

                ws.html(`
                    <div class="wb-card">
                        <div class="wb-header-row">
                            <div>
                                <h3 class="wb-title">Ready to Deliver (${orders.length})</h3>
                                <p class="wb-subtitle">Combine orders into one Zone-sorted Pick List</p>
                            </div>
                            <button class="wb-btn-wave" id="btn-wave-pick">
                                ⚡ Create Combined Pick (<span id="sel-count">0</span>)
                            </button>
                        </div>
                        <div style="margin-bottom:12px;">
                            <button class="wb-btn-ghost" id="btn-select-all">✓ Select All Orders</button>
                        </div>
                        ${cards}
                    </div>
                `);

                const updateCount = () => ws.find('#sel-count').text(this.selected_orders.size);

                ws.find('.wb-order-item').on('click', (e) => {
                    if ($(e.target).is('button, input')) return;
                    const chk = $(e.currentTarget).find('.so-chk');
                    chk.prop('checked', !chk.prop('checked')).trigger('change');
                });

                ws.find('.so-chk').on('change', (e) => {
                    const so = $(e.currentTarget).val();
                    const card = $(e.currentTarget).closest('.wb-order-item');
                    if ($(e.currentTarget).is(':checked')) {
                        this.selected_orders.add(so);
                        card.addClass('selected');
                    } else {
                        this.selected_orders.delete(so);
                        card.removeClass('selected');
                    }
                    updateCount();
                });

                ws.find('#btn-select-all').on('click', () => {
                    const allSelected = this.selected_orders.size === orders.length;
                    ws.find('.so-chk').prop('checked', !allSelected).trigger('change');
                });

                ws.find('.single-pick-btn').on('click', (e) => {
                    e.stopPropagation();
                    this.generate_and_print_pick([$(e.currentTarget).data('so')]);
                });

                ws.find('#btn-wave-pick').on('click', () => {
                    if (!this.selected_orders.size) {
                        frappe.show_alert({ message: 'Select at least one order first', indicator: 'orange' });
                        return;
                    }
                    this.generate_and_print_pick(Array.from(this.selected_orders));
                });
            }
        });
    }

    generate_and_print_pick(so_list) {
        frappe.call({
            method: 'warehouse_barcode.warehouse_barcode.api.create_wave_pick_list',
            args: { sales_orders_json: JSON.stringify(so_list) },
            callback: (r) => {
                const pl_name = r.message;
                this.feedback(true);
                frappe.show_alert({ message: `Created ${pl_name}`, indicator: 'green' });
                window.open(`/printview?doctype=Pick%20List&name=${encodeURIComponent(pl_name)}&trigger_print=1&format=Wave%20Pick%20List`, '_blank');
                this.render_create_pick();
            }
        });
    }

    render_pack_station() {
        const ws = this.page.main.find('#workspace');
        if (!this.pack_state) {
            ws.html(`
                <div class="wb-card text-center py-5">
                    <div style="font-size:48px; margin-bottom:10px;">🎯</div>
                    <h3 class="wb-title">Scan Pick List Barcode</h3>
                    <p class="wb-subtitle">Scan the <strong>PL-YY-MM-DD-0001</strong> barcode on your Pick List to start verifying.</p>
                </div>
            `);
            return;
        }

        const st = this.pack_state;
        const current_order = st.orders[this.active_order_idx];

        const total_req = current_order.items.reduce((acc, i) => acc + i.required_qty, 0);
        const total_scan = current_order.items.reduce((acc, i) => acc + i.scanned_qty, 0);
        const pct = total_req ? Math.round((total_scan / total_req) * 100) : 0;

        let celebration = st.all_packed ? `
            <div class="wb-celebrate">
                <div style="font-size:28px; font-weight:800; margin-bottom:4px;">🎉 ALL ORDERS PACKED!</div>
                <div style="font-size:14px;">Assign Delivery Man or Counter Handover & Print Labels below.</div>
            </div>
        ` : '';

        let pills = st.orders.map((o, idx) => `
            <button class="wb-pill ${idx === this.active_order_idx ? 'active' : ''} ${o.packed ? 'packed' : ''}" data-idx="${idx}">
                ${o.packed ? '✅' : '⏳'} ${o.sales_order}
            </button>
        `).join('');

        let sku_cards = current_order.items.map(it => {
            const done = it.scanned_qty >= it.required_qty;
            return `
                <div class="wb-sku-row ${done ? 'verified' : ''}">
                    <div>
                        <div style="font-weight:800; font-size:15px; color:#1e1b4b;">${it.item_code}</div>
                        <div style="font-size:13px; color:#475569;">${it.item_name}</div>
                        <span class="wb-zone-tag" style="${this.get_zone_badge(it.zone)}">📍 ${it.zone || 'Zone'} • ${it.warehouse}</span>
                    </div>
                    <div class="wb-qty-pill">
                        ${done ? '✓ ' : ''}${it.scanned_qty} / ${it.required_qty}
                    </div>
                </div>
            `;
        }).join('');

        let footer_block = current_order.packed ? `
            <div class="wb-tracking-box">
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
                    <div>
                        <div style="font-size:11px; font-weight:800; color:#4f46e5;">INTERNAL TRACKING ID</div>
                        <div style="font-size:20px; font-weight:900; color:#1e1b4b;">${current_order.tracking_id}</div>
                        <div style="font-size:12px; color:#059669; font-weight:700;">
                            ${current_order.delivery_mode}: ${current_order.delivery_man || 'Unassigned'}
                        </div>
                    </div>
                    <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                        <select id="sel-del-mode" class="form-control" style="width:195px; border-radius:10px; font-weight:600;">
                            <option value="In-House Delivery" ${current_order.delivery_mode === 'In-House Delivery' ? 'selected' : ''}>🚚 In-House Delivery</option>
                            <option value="Direct Customer Handover" ${current_order.delivery_mode === 'Direct Customer Handover' ? 'selected' : ''}>🤝 Direct Customer Handover</option>
                        </select>
                        <input type="text" id="inp-del-man" class="form-control" style="width:155px; border-radius:10px;"
                            placeholder="Driver Name..." value="${current_order.delivery_man === 'Counter Handover' ? '' : (current_order.delivery_man || '')}">
                        <button class="wb-btn-label" id="btn-save-handover" data-dn="${current_order.delivery_note}">
                            🏷️ Assign & Print 4×6
                        </button>
                        <button class="wb-btn-invoice" id="btn-print-invoice" data-dn="${current_order.delivery_note}">
                            🧾 Print Invoice
                        </button>
                    </div>
                </div>
            </div>
        ` : `
            <div style="background:linear-gradient(90deg,#eef2ff,#fdf2f8); border-radius:12px; padding:12px; text-align:center; font-size:13px; color:#4338ca; font-weight:600;">
                🔒 Scan every physical item barcode above to auto-generate the Tracking ID
            </div>
        `;

        ws.html(`
            ${celebration}
            <div class="wb-card">
                <div class="wb-header-row">
                    <div>
                        <span style="font-size:12px; font-weight:800; color:#7c3aed;">PICK LIST: ${st.pick_list}</span>
                        <h3 class="wb-title">${current_order.customer_name}</h3>
                        <p class="wb-subtitle">Order: <strong>${current_order.sales_order}</strong></p>
                    </div>
                    <button class="wb-btn-ghost" id="btn-reset-pack">Switch Pick List</button>
                </div>

                <div class="wb-pills">${pills}</div>
                <div class="wb-progress-wrap"><div class="wb-progress-fill" style="width:${pct}%;"></div></div>
                ${sku_cards}
                ${footer_block}
            </div>
        `);

        ws.find('.wb-pill').on('click', (e) => {
            this.active_order_idx = parseInt($(e.currentTarget).data('idx'));
            this.render_pack_station();
        });

        ws.find('#btn-reset-pack').on('click', () => {
            this.pack_state = null;
            this.render_pack_station();
        });

        ws.find('#btn-save-handover').on('click', (e) => {
            const dn = $(e.currentTarget).data('dn');
            const mode = ws.find('#sel-del-mode').val();
            const driver = ws.find('#inp-del-man').val().trim();
            if (mode === 'In-House Delivery' && !driver) {
                frappe.show_alert({ message: 'Enter Delivery Man name first', indicator: 'orange' });
                return;
            }
            frappe.call({
                method: 'warehouse_barcode.warehouse_barcode.api.assign_delivery_handover',
                args: { delivery_note_name: dn, delivery_mode: mode, delivery_man: driver },
                callback: () => {
                    this.feedback(true);
                    window.open(`/printview?doctype=Delivery%20Note&name=${encodeURIComponent(dn)}&trigger_print=1&format=Dispatch%20Label%204x6`, '_blank');
                    this.load_pick_list_for_packing(this.pack_state.pick_list);
                }
            });
        });

        ws.find('#btn-print-invoice').on('click', (e) => {
            const dn = $(e.currentTarget).data('dn');
            frappe.call({
                method: 'warehouse_barcode.warehouse_barcode.api.create_and_get_invoice',
                args: { delivery_note_name: dn },
                callback: (r) => {
                    window.open(`/printview?doctype=Sales%20Invoice&name=${encodeURIComponent(r.message)}&trigger_print=1`, '_blank');
                }
            });
        });
    }

    render_reports() {
        const ws = this.page.main.find('#workspace');
        ws.html(`<div class="wb-card text-center text-muted py-5">Loading warehouse analytics...</div>`);

        frappe.call({
            method: 'warehouse_barcode.warehouse_barcode.api.get_warehouse_report',
            args: { date_range: this.report_range, search: this.report_search },
            callback: (r) => {
                const data = r.message || { kpis: {}, pick_lists: [], completed_orders: [] };
                this.last_report_data = data;
                const k = data.kpis;

                let orders_rows = data.completed_orders.map(o => `
                    <tr>
                        <td>
                            <strong style="color:#4f46e5; font-size:14px;">${o.custom_tracking_id || '-'}</strong><br>
                            <small style="color:#64748b;">${o.posting_date}</small>
                        </td>
                        <td>
                            <strong>${o.sales_order}</strong><br>
                            <small style="color:#64748b;">DN: ${o.name}</small>
                        </td>
                        <td>
                            <strong>${o.customer_name}</strong><br>
                            <small style="color:#059669; font-weight:700;">${o.custom_delivery_mode || 'Dispatch'} (${o.custom_delivery_man || 'Unassigned'})</small>
                        </td>
                        <td><strong>${parseInt(o.total_qty)} pcs</strong></td>
                        <td style="text-align:right; white-space:nowrap;">
                            <button class="wb-btn-label rep-label-btn" data-dn="${o.name}">🏷️ Label</button>
                            <button class="wb-btn-invoice rep-inv-btn" data-dn="${o.name}" data-inv="${o.sales_invoice || ''}">🧾 Invoice</button>
                        </td>
                    </tr>
                `).join('');

                let pl_rows = data.pick_lists.map(p => `
                    <tr>
                        <td><strong style="color:#7c3aed;">${p.name}</strong></td>
                        <td>${p.orders_count} Orders</td>
                        <td><strong>${parseInt(p.total_qty)} pcs</strong></td>
                        <td>${p.packer_name}</td>
                        <td style="text-align:right;">
                            <button class="wb-btn-ghost rep-pl-btn" data-pl="${p.name}">📋 Reprint Pick</button>
                        </td>
                    </tr>
                `).join('');

                ws.html(`
                    <div class="wb-kpi-grid">
                        <div class="wb-kpi" style="background:linear-gradient(135deg,#f59e0b,#ea580c);">
                            <div class="wb-kpi-num">${k.ready_to_pick || 0}</div>
                            <div class="wb-kpi-lbl">⏳ Ready to Pick</div>
                        </div>
                        <div class="wb-kpi" style="background:linear-gradient(135deg,#6366f1,#4f46e5);">
                            <div class="wb-kpi-num">${k.completed_pick_lists || 0}</div>
                            <div class="wb-kpi-lbl">📋 Compiled Pick Lists</div>
                        </div>
                        <div class="wb-kpi" style="background:linear-gradient(135deg,#10b981,#059669);">
                            <div class="wb-kpi-num">${k.packed_orders || 0}</div>
                            <div class="wb-kpi-lbl">✅ Packed Orders</div>
                        </div>
                        <div class="wb-kpi" style="background:linear-gradient(135deg,#ec4899,#db2777);">
                            <div class="wb-kpi-num">${k.items_verified || 0}</div>
                            <div class="wb-kpi-lbl">📦 Items Verified</div>
                        </div>
                    </div>

                    <div class="wb-card">
                        <div class="wb-header-row" style="margin-bottom:0;">
                            <div style="display:flex; gap:6px; flex-wrap:wrap;">
                                <button class="wb-btn-ghost range-btn ${this.report_range === 'today' ? 'active-filter' : ''}" data-range="today">Today</button>
                                <button class="wb-btn-ghost range-btn ${this.report_range === 'yesterday' ? 'active-filter' : ''}" data-range="yesterday">Yesterday</button>
                                <button class="wb-btn-ghost range-btn ${this.report_range === 'week' ? 'active-filter' : ''}" data-range="week">Last 7 Days</button>
                                <button class="wb-btn-ghost range-btn ${this.report_range === 'all' ? 'active-filter' : ''}" data-range="all">All Time</button>
                            </div>
                            <div style="display:flex; gap:8px; flex-wrap:wrap;">
                                <input type="text" id="rep-search-input" class="form-control" style="width:200px; border-radius:10px;"
                                    placeholder="Search Tracking / Customer..." value="${this.report_search}">
                                <button class="wb-btn-wave" style="padding:8px 14px; font-size:12px;" id="btn-export-csv">📥 Export CSV</button>
                            </div>
                        </div>
                    </div>

                    <div class="wb-card">
                        <div class="wb-header-row">
                            <div>
                                <h3 class="wb-title">✅ Completed Orders & Handover Log (${data.completed_orders.length})</h3>
                                <p class="wb-subtitle">Track driver assignments, counter pickups, and reprint labels/invoices</p>
                            </div>
                        </div>
                        <div style="overflow-x:auto;">
                            <table class="wb-rep-table">
                                <thead>
                                    <tr>
                                        <th>Tracking ID</th>
                                        <th>Order / DN</th>
                                        <th>Customer & Delivery</th>
                                        <th>Qty</th>
                                        <th style="text-align:right;">Reprint Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${orders_rows || '<tr><td colspan="5" class="text-center text-muted">No completed orders in this period.</td></tr>'}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div class="wb-card">
                        <div class="wb-header-row">
                            <div>
                                <h3 class="wb-title">📋 Compiled Pick Lists (${data.pick_lists.length})</h3>
                                <p class="wb-subtitle">History of single and multi-order wave pick lists</p>
                            </div>
                        </div>
                        <div style="overflow-x:auto;">
                            <table class="wb-rep-table">
                                <thead>
                                    <tr>
                                        <th>Pick List ID</th>
                                        <th>Batch Size</th>
                                        <th>Total Picked</th>
                                        <th>Staff</th>
                                        <th style="text-align:right;">Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${pl_rows || '<tr><td colspan="5" class="text-center text-muted">No compiled pick lists in this period.</td></tr>'}
                                </tbody>
                            </table>
                        </div>
                    </div>
                `);

                ws.find('.range-btn').on('click', (e) => {
                    this.report_range = $(e.currentTarget).data('range');
                    this.render_reports();
                });

                ws.find('#rep-search-input').on('keypress', (e) => {
                    if (e.which === 13) {
                        this.report_search = $(e.currentTarget).val().trim();
                        this.render_reports();
                    }
                });

                ws.find('.rep-label-btn').on('click', (e) => {
                    const dn = $(e.currentTarget).data('dn');
                    window.open(`/printview?doctype=Delivery%20Note&name=${encodeURIComponent(dn)}&trigger_print=1&format=Dispatch%20Label%204x6`, '_blank');
                });

                ws.find('.rep-inv-btn').on('click', (e) => {
                    const dn = $(e.currentTarget).data('dn');
                    const inv = $(e.currentTarget).data('inv');
                    if (inv) {
                        window.open(`/printview?doctype=Sales%20Invoice&name=${encodeURIComponent(inv)}&trigger_print=1`, '_blank');
                    } else {
                        frappe.call({
                            method: 'warehouse_barcode.warehouse_barcode.api.create_and_get_invoice',
                            args: { delivery_note_name: dn },
                            callback: (res) => {
                                window.open(`/printview?doctype=Sales%20Invoice&name=${encodeURIComponent(res.message)}&trigger_print=1`, '_blank');
                                this.render_reports();
                            }
                        });
                    }
                });

                ws.find('.rep-pl-btn').on('click', (e) => {
                    const pl = $(e.currentTarget).data('pl');
                    window.open(`/printview?doctype=Pick%20List&name=${encodeURIComponent(pl)}&trigger_print=1&format=Wave%20Pick%20List`, '_blank');
                });

                ws.find('#btn-export-csv').on('click', () => this.export_dispatch_csv());
            }
        });
    }

    export_dispatch_csv() {
        const rows = (this.last_report_data && this.last_report_data.completed_orders) || [];
        if (!rows.length) {
            frappe.show_alert({ message: 'No orders to export', indicator: 'orange' });
            return;
        }
        let csv = 'Tracking ID,Date,Sales Order,Delivery Note,Sales Invoice,Customer,Delivery Mode,Delivery Man,Total Qty\n';
        rows.forEach(r => {
            csv += `"${r.custom_tracking_id || ''}","${r.posting_date}","${r.sales_order}","${r.name}","${r.sales_invoice || ''}","${r.customer_name}","${r.custom_delivery_mode || ''}","${r.custom_delivery_man || ''}","${r.total_qty}"\n`;
        });
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `Handover_Manifest_${frappe.datetime.nowdate()}.csv`;
        link.click();
    }

    on_barcode(code) {
        frappe.call({
            method: 'warehouse_barcode.warehouse_barcode.api.resolve_barcode',
            args: { barcode: code },
            callback: (r) => {
                const res = r.message;
                if (res.type === 'Pick List') {
                    this.feedback(true);
                    this.tab = 'pack_station';
                    this.page.main.find('.wb-nav-btn').removeClass('active');
                    this.page.main.find('.wb-nav-btn[data-tab="pack_station"]').addClass('active');
                    this.load_pick_list_for_packing(res.name);
                    return;
                }
                if (this.tab === 'pack_station' && this.pack_state && res.item) {
                    this.verify_scanned_item(res.item.name);
                }
            },
            error: () => this.feedback(false)
        });
    }

    load_pick_list_for_packing(pick_list_name) {
        frappe.call({
            method: 'warehouse_barcode.warehouse_barcode.api.get_pick_list_pack_state',
            args: { pick_list_name },
            callback: (r) => {
                this.pack_state = r.message;
                const first_unpacked = this.pack_state.orders.findIndex(o => !o.packed);
                this.active_order_idx = first_unpacked >= 0 ? first_unpacked : 0;
                this.render_pack_station();
            }
        });
    }

    verify_scanned_item(item_code) {
        const order = this.pack_state.orders[this.active_order_idx];
        if (order.packed) {
            this.feedback(false);
            frappe.show_alert({ message: 'Order already packed! Switch to an unpacked order.', indicator: 'orange' });
            return;
        }

        const line = order.items.find(i => i.item_code === item_code && i.scanned_qty < i.required_qty);
        if (!line) {
            this.feedback(false);
            frappe.show_alert({ message: `Wrong or extra item: ${item_code}`, indicator: 'red' });
            return;
        }

        line.scanned_qty += 1;
        this.feedback(true);
        this.render_pack_station();

        if (order.items.every(i => i.scanned_qty === i.required_qty)) {
            frappe.call({
                method: 'warehouse_barcode.warehouse_barcode.api.finalize_packed_order',
                args: {
                    pick_list_name: this.pack_state.pick_list,
                    sales_order: order.sales_order,
                    scanned_items_json: JSON.stringify(order.items)
                },
                callback: (r) => {
                    this.feedback(true);
                    frappe.show_alert({ message: `Packed! Tracking: ${r.message.tracking_id}`, indicator: 'green' });
                    this.load_pick_list_for_packing(this.pack_state.pick_list);
                }
            });
        }
    }
}
