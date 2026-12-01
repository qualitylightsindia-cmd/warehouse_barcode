frappe.pages['barcode-scanner'].on_page_load = function(wrapper) {
    let page = frappe.ui.make_app_page({
        parent: wrapper,
        title: 'FR BARCODE',
        single_column: true
    });
    $(wrapper).find('.page-head').hide();
    new FRBarcodeApp(page);
};

class FRBarcodeApp {
    constructor(page) {
        this.page = page;
        this.pl_tab = 'create_picklist'; // 'create_picklist' | 'active_picklists' | 'completed_picklists'
        this.selected_orders = new Set();
        this.opened_pl = null;
        this.pack_state = null;
        this.active_order_idx = 0;
        this.insight_range = 'today'; // 'today' | 'yesterday' | 'week' | 'all'

        this.inject_styles();
        this.setup_layout();
        this.bind_events();
        this.render_picklist_section();
        this.render_pack_section();
        this.render_insights_section();
    }

    get_zone_badge(zone) {
        const z = (zone || '').toUpperCase();
        if (z.includes('A')) return 'background:#eef2ff; color:#3730a3; border:1px solid #c7d2fe;';
        if (z.includes('B')) return 'background:#fef3c7; color:#92400e; border:1px solid #fde68a;';
        if (z.includes('C')) return 'background:#ccfbf1; color:#115e59; border:1px solid #99f6e4;';
        return 'background:#f1f5f9; color:#334155; border:1px solid #cbd5e1;';
    }

    inject_styles() {
        if ($('#fr-barcode-css').length) return;
        $('head').append(`
            <style id="fr-barcode-css">
                .fr-shell {
                    background: linear-gradient(180deg, #f8fafc 0%, #eef2f6 100%);
                    min-height: calc(100vh - 55px);
                    padding: 12px 12px 44px 12px;
                    font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
                    color: #0f172a;
                }
                @media (min-width: 768px) {
                    .fr-shell { padding: 18px 24px 48px 24px; }
                }
                .fr-container { max-width: 1200px; margin: 0 auto; }

                /* Modern Mobile-First Brand Header */
                .fr-topbar {
                    background: linear-gradient(135deg, #0f172a 0%, #1e1b4b 60%, #312e81 100%);
                    color: #fff;
                    border-radius: 18px;
                    padding: 16px 18px;
                    margin-bottom: 14px;
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    flex-wrap: wrap;
                    gap: 10px;
                    box-shadow: 0 10px 25px rgba(15, 23, 42, 0.18);
                }
                .fr-brand { display: flex; align-items: center; gap: 10px; }
                .fr-logo-badge {
                    background: linear-gradient(135deg, #f59e0b, #ea580c);
                    color: #fff; font-weight: 900; font-size: 14px;
                    padding: 8px 10px; border-radius: 12px; letter-spacing: 0.04em;
                }
                .fr-topbar h2 { margin: 0; font-size: 20px; font-weight: 900; letter-spacing: 0.02em;  color: #ffffff !important;}
                .fr-topbar p { margin: 2px 0 0 0; font-size: 12px; color: #cbd5e1 !important; }
                .fr-live-pill {
                    background: rgba(16, 185, 129, 0.16);
                    border: 1px solid rgba(52, 211, 153, 0.5);
                    color: #6ee7b7;
                    padding: 6px 12px;
                    border-radius: 999px;
                    font-size: 11.5px;
                    font-weight: 800;
                }

                /* Section Cards */
                .fr-card {
                    background: #ffffff;
                    border: 1px solid #e2e8f0;
                    border-radius: 18px;
                    box-shadow: 0 4px 16px rgba(15, 23, 42, 0.04);
                    margin-bottom: 16px;
                    overflow: hidden;
                }

                /* Horizontal Pick List Tabs (Scrollable on Mobile) */
                .fr-htab-bar {
                    background: #f8fafc;
                    border-bottom: 1px solid #e2e8f0;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding: 8px 12px;
                    gap: 8px;
                    overflow-x: auto;
                    -webkit-overflow-scrolling: touch;
                }
                .fr-htabs { display: flex; gap: 6px; width: 100%; }
                .fr-htab-btn {
                    flex: 1;
                    background: transparent;
                    border: 1px solid transparent;
                    border-radius: 12px;
                    color: #475569;
                    padding: 10px 12px;
                    font-size: 13px;
                    font-weight: 800;
                    cursor: pointer;
                    white-space: nowrap;
                    text-align: center;
                    transition: all 0.18s ease;
                }
                .fr-htab-btn:hover { background: #e2e8f0; color: #0f172a; }
                .fr-htab-btn.active {
                    background: #0f172a;
                    color: #ffffff;
                    box-shadow: 0 4px 12px rgba(15, 23, 42, 0.16);
                }

                .fr-card-body { padding: 16px; }
                @media (min-width: 768px) { .fr-card-body { padding: 20px; } }

                .fr-header-row {
                    display: flex; justify-content: space-between; align-items: center;
                    flex-wrap: wrap; gap: 10px; margin-bottom: 14px;
                }
                .fr-title { font-size: 17px; font-weight: 800; margin: 0; color: #0f172a; }
                .fr-subtitle { font-size: 12.5px; color: #64748b; margin: 2px 0 0 0; }

                /* Responsive Horizontal Tables */
                .fr-table-wrap { overflow-x: auto; border: 1px solid #e2e8f0; border-radius: 12px; -webkit-overflow-scrolling: touch; }
                .fr-table { width: 100%; border-collapse: collapse; text-align: left; }
                .fr-table th {
                    background: #f8fafc; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em;
                    color: #475569; font-weight: 800; padding: 11px 12px; border-bottom: 1px solid #e2e8f0; white-space: nowrap;
                }
                .fr-table td { padding: 12px; font-size: 13.5px; border-bottom: 1px solid #f1f5f9; vertical-align: middle; }
                .fr-table tr.fr-row:hover { background: #f8fafc; }
                .fr-table tr.fr-row.selected { background: #eef2ff; }
                .fr-chk { width: 19px; height: 19px; accent-color: #4f46e5; cursor: pointer; }

                /* Opened Pick List Detail Panel */
                .fr-open-panel {
                    margin-top: 14px;
                    background: #f8fafc;
                    border: 2px solid #4f46e5;
                    border-radius: 14px;
                    padding: 14px;
                }
                .fr-open-header {
                    display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;
                    padding-bottom: 10px; margin-bottom: 10px; border-bottom: 1px solid #cbd5e1;
                }
                .fr-order-box { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; margin-bottom: 10px; }
                .fr-subtable { width: 100%; border-collapse: collapse; margin-top: 8px; }
                .fr-subtable th { background: #f1f5f9; font-size: 11px; color: #334155; padding: 7px 9px; border-bottom: 1px solid #cbd5e1; }
                .fr-subtable td { padding: 8px 9px; font-size: 12.5px; border-bottom: 1px solid #f1f5f9; }

                /* Touch-Friendly Buttons */
                .fr-btn-primary {
                    background: linear-gradient(135deg, #4f46e5, #6366f1); color: #fff; border: none;
                    border-radius: 11px; padding: 10px 16px; font-weight: 800; font-size: 13px; cursor: pointer;
                    box-shadow: 0 4px 12px rgba(79, 70, 229, 0.25);
                }
                .fr-btn-pack {
                    background: linear-gradient(135deg, #059669, #10b981); color: #fff; border: none;
                    border-radius: 10px; padding: 8px 14px; font-weight: 800; font-size: 12.5px; cursor: pointer; white-space: nowrap;
                }
                .fr-btn-amber {
                    background: linear-gradient(135deg, #f59e0b, #d97706); color: #fff; border: none;
                    border-radius: 10px; padding: 10px 14px; font-weight: 800; font-size: 13px; cursor: pointer;
                }
                .fr-btn-ghost {
                    background: #ffffff; border: 1px solid #cbd5e1; color: #0f172a;
                    border-radius: 10px; padding: 8px 12px; font-weight: 700; font-size: 12.5px; cursor: pointer; white-space: nowrap;
                }
                .fr-btn-ghost.active { background: #0f172a; color: #fff; border-color: #0f172a; }

                .fr-badge { display: inline-block; padding: 3px 9px; border-radius: 999px; font-size: 11px; font-weight: 800; }
                .fr-badge-amber { background: #fef3c7; color: #92400e; }
                .fr-badge-green { background: #d1fae5; color: #065f46; }
                .fr-badge-blue { background: #dbeafe; color: #1e40af; }

                /* PACK STATION SECTION */
                .fr-pack-banner {
                    background: linear-gradient(135deg, #065f46, #047857);
                    color: #fff; padding: 13px 18px;
                    display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;
                }
                .fr-pack-banner h3 { margin: 0; font-size: 16px; font-weight: 800; }
                .fr-scanner-bar {
                    background: #f8fafc; border: 2px solid #cbd5e1; border-radius: 14px;
                    padding: 8px 12px; display: flex; align-items: center; gap: 8px; margin-bottom: 14px;
                }
                .fr-scanner-bar:focus-within { border-color: #4f46e5; background: #fff; box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.15); }
                .fr-scanner-bar.flash-ok { border-color: #10b981 !important; background: #ecfdf5 !important; }
                .fr-scanner-bar.flash-err { border-color: #f43f5e !important; background: #fff1f2 !important; }
                .fr-input { border: none !important; outline: none !important; box-shadow: none !important; font-size: 15px; font-weight: 700; width: 100%; background: transparent; color: #0f172a; }

                .fr-pack-grid { display: grid; grid-template-columns: 1fr; gap: 14px; }
                @media (min-width: 860px) { .fr-pack-grid { grid-template-columns: 340px 1fr; } }

                .fr-pack-col { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; padding: 14px; }
                .fr-order-pill {
                    width: 100%; text-align: left; padding: 11px 12px; border-radius: 10px;
                    border: 1.5px solid #cbd5e1; background: #fff; margin-bottom: 8px; cursor: pointer;
                    display: flex; justify-content: space-between; align-items: center;
                }
                .fr-order-pill.active { border-color: #4f46e5; background: #eef2ff; }
                .fr-order-pill.packed { border-color: #10b981; background: #ecfdf5; }

                .fr-progress-wrap { height: 9px; background: #e2e8f0; border-radius: 999px; overflow: hidden; margin: 10px 0 14px 0; }
                .fr-progress-fill { height: 100%; background: linear-gradient(90deg, #4f46e5, #10b981); transition: width 0.3s ease; }

                .fr-sku-card {
                    display: flex; align-items: center; justify-content: space-between; gap: 10px;
                    padding: 12px 14px; border-radius: 12px; border: 1.5px solid #e2e8f0;
                    margin-bottom: 8px; background: #fff;
                }
                .fr-sku-card.verified { border-color: #10b981; background: #ecfdf5; }
                .fr-qty-pill { font-size: 14px; font-weight: 800; padding: 6px 12px; border-radius: 999px; background: #fef3c7; color: #92400e; white-space: nowrap; }
                .fr-sku-card.verified .fr-qty-pill { background: #10b981; color: #fff; }
                .fr-tracking-box { background: #fff; border: 2px dashed #4f46e5; border-radius: 12px; padding: 12px; margin-top: 12px; }
                .fr-celebrate { background: linear-gradient(135deg, #059669, #10b981); color: #fff; border-radius: 12px; padding: 14px; text-align: center; margin-bottom: 14px; }

                /* INSIGHTS DASHBOARD SECTION (MOBILE-FIRST KPI CARDS) */
                .fr-kpi-grid {
                    display: grid;
                    grid-template-columns: repeat(2, 1fr);
                    gap: 10px;
                    margin-bottom: 16px;
                }
                @media (min-width: 768px) {
                    .fr-kpi-grid { grid-template-columns: repeat(4, 1fr); gap: 14px; }
                }
                .fr-kpi-card {
                    border-radius: 16px;
                    padding: 16px;
                    color: #fff;
                    box-shadow: 0 8px 20px rgba(15, 23, 42, 0.1);
                }
                .fr-kpi-val { font-size: 28px; font-weight: 900; line-height: 1.1; }
                .fr-kpi-lbl { font-size: 11.5px; font-weight: 800; opacity: 0.92; margin-top: 4px; text-transform: uppercase; letter-spacing: 0.03em; }
                .fr-date-pills { display: flex; gap: 6px; flex-wrap: wrap; }
            </style>
        `);
    }

    setup_layout() {
        this.page.main.html(`
            <div class="fr-shell">
                <div class="fr-container">
                    <!-- APP HEADER -->
                    <div class="fr-topbar">
                        <div class="fr-brand">
                            <div class="fr-logo-badge"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"><path d="M3 5v14M7 5v14M10 5v14M14 5v14M17 5v14M21 5v14"/></svg></div>
                            <div>
                                <h2>FR BARCODE</h2>
                                <p>Pick • Pack • Dispatch & Real-Time Insights</p>
                            </div>
                        </div>
                        <div class="fr-live-pill">🟢 SCANNER ONLINE</div>
                    </div>

                    <!-- 1. TOP HORIZONTAL PICK LIST MENU -->
                    <div class="fr-card">
                        <div class="fr-htab-bar">
                            <div class="fr-htabs">
                                <button class="fr-htab-btn active" data-pltab="create_picklist">📦 Create Pick List</button>
                                <button class="fr-htab-btn" data-pltab="active_picklists">📋 Active Pick Lists</button>
                                <button class="fr-htab-btn" data-pltab="completed_picklists">✅ Completed Pick Lists</button>
                            </div>
                        </div>
                        <div class="fr-card-body" id="picklist-workspace"></div>
                    </div>

                    <!-- 2. MIDDLE PACK STATION (SCAN / ENTER PICK LIST ID OR CLICK PACK NOW ABOVE) -->
                    <div class="fr-card" id="pack-section-anchor">
                        <div class="fr-pack-banner">
                            <h3>🏷️ Pack Station</h3>
                            <span style="font-size:12px; opacity:0.9;">Scan or enter Pick List ID • Direct Pack Ready</span>
                        </div>
                        <div class="fr-card-body" id="pack-workspace"></div>
                    </div>

                    <!-- 3. BOTTOM INSIGHTS DASHBOARD (DATE-FILTERED KPIs + RECENT DISPATCHES) -->
                    <div class="fr-card">
                        <div class="fr-card-body" id="insights-workspace"></div>
                    </div>
                </div>
            </div>
        `);

        this.page.main.find('.fr-htab-btn').on('click', (e) => {
            this.pl_tab = $(e.currentTarget).data('pltab');
            this.opened_pl = null;
            this.page.main.find('.fr-htab-btn').removeClass('active');
            $(e.currentTarget).addClass('active');
            this.render_picklist_section();
        });
    }

    bind_events() {
        $(document).on('keypress', '#scanner-input', (e) => {
            if (e.which === 13) {
                e.preventDefault();
                const input = $(e.currentTarget);
                const val = input.val().trim();
                input.val('');
                if (val) this.on_barcode(val);
            }
        });
    }

    feedback(ok = true) {
        const box = this.page.main.find('#scanner-box');
        if (box.length) {
            box.removeClass('flash-ok flash-err');
            void box[0].offsetWidth;
            box.addClass(ok ? 'flash-ok' : 'flash-err');
            setTimeout(() => box.removeClass('flash-ok flash-err'), 500);
        }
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

    /* =========================================================================
       SECTION 1: HORIZONTAL PICK LIST TABS
       ========================================================================= */
    render_picklist_section() {
        if (this.pl_tab === 'create_picklist') this.render_create_picklist();
        else if (this.pl_tab === 'active_picklists') this.render_picklist_table('active');
        else this.render_picklist_table('completed');
    }

    render_create_picklist() {
        const ws = this.page.main.find('#picklist-workspace');
        this.selected_orders.clear();
        ws.html(`<div class="text-center text-muted py-4">Loading Ready to Pick orders...</div>`);

        frappe.call({
            method: 'warehouse_barcode.warehouse_barcode.api.get_ready_orders',
            callback: (r) => {
                const orders = r.message || [];
                if (!orders.length) {
                    ws.html(`
                        <div class="text-center py-4">
                            <h4 class="fr-title">All Orders Picked!</h4>
                            <p class="fr-subtitle">No Sales Orders waiting in Ready to Deliver.</p>
                            <button class="fr-btn-ghost" style="margin-top:10px;" id="btn-jump-active">View Active Pick Lists →</button>
                        </div>
                    `);
                    ws.find('#btn-jump-active').on('click', () => {
                        this.page.main.find('.fr-htab-btn[data-pltab="active_picklists"]').click();
                    });
                    return;
                }

                let rows = orders.map(o => `
                    <tr class="fr-row" data-so="${o.name}">
                        <td style="width:36px;"><input type="checkbox" class="fr-chk so-chk" value="${o.name}"></td>
                        <td><strong>${o.name}</strong></td>
                        <td>${o.customer_name}</td>
                        <td>${o.transaction_date}</td>
                        <td><span class="fr-badge fr-badge-blue">${parseInt(o.total_qty)} pcs</span></td>
                        <td style="text-align:right;">
                            <button class="fr-btn-ghost single-pick-btn" data-so="${o.name}">Create Pick →</button>
                        </td>
                    </tr>
                `).join('');

                ws.html(`
                    <div class="fr-header-row">
                        <div>
                            <h3 class="fr-title">Orders Ready to Pick (${orders.length})</h3>
                            <p class="fr-subtitle">Select orders and generate a Zone-sorted Pick List</p>
                        </div>
                        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                            <button class="fr-btn-ghost" id="btn-select-all">✓ Select All</button>
                            <button class="fr-btn-primary" id="btn-wave-pick">
                                ⚡ Create Pick List (<span id="sel-count">0</span>)
                            </button>
                        </div>
                    </div>
                    <div class="fr-table-wrap">
                        <table class="fr-table">
                            <thead>
                                <tr>
                                    <th></th>
                                    <th>Order ID</th>
                                    <th>Customer</th>
                                    <th>Date</th>
                                    <th>Qty</th><th>Packed By</th>
                                    <th style="text-align:right;">Quick Action</th>
                                </tr>
                            </thead>
                            <tbody>${rows}</tbody>
                        </table>
                    </div>
                `);

                const updateCount = () => ws.find('#sel-count').text(this.selected_orders.size);

                ws.find('tr.fr-row').on('click', (e) => {
                    if ($(e.target).is('button, input')) return;
                    const chk = $(e.currentTarget).find('.so-chk');
                    chk.prop('checked', !chk.prop('checked')).trigger('change');
                });

                ws.find('.so-chk').on('change', (e) => {
                    const so = $(e.currentTarget).val();
                    const tr = $(e.currentTarget).closest('tr');
                    if ($(e.currentTarget).is(':checked')) {
                        this.selected_orders.add(so);
                        tr.addClass('selected');
                    } else {
                        this.selected_orders.delete(so);
                        tr.removeClass('selected');
                    }
                    updateCount();
                });

                ws.find('#btn-select-all').on('click', () => {
                    const allSelected = this.selected_orders.size === orders.length;
                    ws.find('.so-chk').prop('checked', !allSelected).trigger('change');
                });

                ws.find('.single-pick-btn').on('click', (e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    this.create_pick_list_action([$(e.currentTarget).attr('data-so')]);
                });

                ws.find('#btn-wave-pick').on('click', () => {
                    if (!this.selected_orders.size) {
                        frappe.show_alert({ message: 'Select at least one order first', indicator: 'orange' });
                        return;
                    }
                    this.create_pick_list_action(Array.from(this.selected_orders));
                });
            }
        });
    }

    create_pick_list_action(so_list) {
        frappe.call({
            method: 'warehouse_barcode.warehouse_barcode.api.create_wave_pick_list',
            args: { sales_orders_json: JSON.stringify(so_list) },
            callback: (r) => {
            if (!r.message) return;
                const pl_name = r.message;
                this.feedback(true);
                frappe.show_alert({ message: `Created ${pl_name}`, indicator: 'green' });
                window.open(`/printview?doctype=Pick%20List&name=${encodeURIComponent(pl_name)}&trigger_print=1&format=Wave%20Pick%20List`, '_blank');
                this.page.main.find('.fr-htab-btn[data-pltab="active_picklists"]').click();
                this.render_insights_section();
            }
        });
    }

    render_picklist_table(status, search = '') {
        const ws = this.page.main.find('#picklist-workspace');
        const is_active = status === 'active';
        ws.html(`<div class="text-center text-muted py-4">Loading ${is_active ? 'Active' : 'Completed'} Pick Lists...</div>`);

        frappe.call({
            method: 'warehouse_barcode.warehouse_barcode.api.get_pick_lists_by_status',
            args: { status, search },
            callback: (r) => {
                const lists = r.message || [];

                let rows = lists.map(pl => {
                    const is_opened = this.opened_pl && this.opened_pl.name === pl.name;
                    return `
                        <tr class="fr-row ${is_opened ? 'selected' : ''}">
                            <td><strong>${pl.name}</strong></td>
                            <td>
                                <strong>${pl.orders_count} Order(s)</strong><br>
                                <small style="color:#64748b;">${pl.orders.map(o => o.sales_order).join(', ')}</small>
                            </td>
                            <td><span class="fr-badge fr-badge-blue">${pl.total_qty} pcs</span></td>
                            <td>
                                <span class="fr-badge ${pl.packed_count === pl.orders_count ? 'fr-badge-green' : 'fr-badge-amber'}">
                                    ${pl.packed_count} / ${pl.orders_count} Packed
                                </span>
                            </td>
                            <td>
                                <div style="font-size:12.5px;">${is_active ? pl.creation : pl.completed_on}</div>
                                <small style="color:#64748b;">${pl.created_by}</small>
                            </td>
                            <td style="text-align:right; white-space:nowrap;">
                                <button class="fr-btn-ghost open-pl-btn ${is_opened ? 'active' : ''}" data-pl="${pl.name}">
                                    ${is_opened ? '📂 Opened' : '📂 Open'}
                                </button>
                                <button class="fr-btn-ghost print-pl-btn" data-pl="${pl.name}">🖨️ Print</button>
                                ${is_active ? `<button class="fr-btn-pack pack-direct-btn" data-pl="${pl.name}">📦 Pack Now ↓</button>` : ''}
                            </td>
                        </tr>
                    `;
                }).join('');

                let open_panel_html = '';
                if (this.opened_pl) {
                    const pl = this.opened_pl;
                    let orders_cards = pl.orders.map(ord => {
                        let sku_rows = ord.items.map(it => `
                            <tr>
                                <td><span class="fr-badge" style="${this.get_zone_badge(it.zone)}">${it.zone}</span></td>
                                <td><strong>${it.item_code}</strong></td>
                                <td>${it.item_name}</td>
                                <td>${it.warehouse}</td>
                                <td><strong>${it.qty} pcs</strong></td>
                            </tr>
                        `).join('');

                        return `
                            <div class="fr-order-box">
                                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
                                    <div>
                                        <strong>Order: ${ord.sales_order}</strong>
                                        <span style="color:#64748b; font-size:13px;"> • ${ord.customer_name}</span>
                                    </div>
                                    ${ord.packed
                                        ? `<span class="fr-badge fr-badge-green">✅ Packed (${ord.tracking_id})</span>`
                                        : `<span class="fr-badge fr-badge-amber">⏳ Awaiting Pack</span>`
                                    }
                                </div>
                                <div class="fr-table-wrap" style="margin-top:8px;">
                                    <table class="fr-subtable">
                                        <thead>
                                            <tr>
                                                <th>Zone</th>
                                                <th>SKU / Item Code</th>
                                                <th>Item Name</th>
                                                <th>Warehouse</th>
                                                <th>Qty</th><th>Packed By</th>
                                            </tr>
                                        </thead>
                                        <tbody>${sku_rows}</tbody>
                                    </table>
                                </div>
                            </div>
                        `;
                    }).join('');

                    open_panel_html = `
                        <div class="fr-open-panel">
                            <div class="fr-open-header">
                                <div>
                                    <h4 class="fr-title">📂 ${pl.name} — Orders & SKUs</h4>
                                    <p class="fr-subtitle">${pl.orders_count} Orders • ${pl.total_qty} Total Units</p>
                                </div>
                                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                                    <button class="fr-btn-ghost print-pl-btn" data-pl="${pl.name}">🖨️ Print</button>
                                    ${is_active ? `<button class="fr-btn-pack pack-direct-btn" data-pl="${pl.name}">📦 Pack Now ↓</button>` : ''}
                                    <button class="fr-btn-ghost" id="btn-close-open-panel">✕ Close</button>
                                </div>
                            </div>
                            ${orders_cards}
                        </div>
                    `;
                }

                ws.html(`
                    <div class="fr-header-row">
                        <div>
                            <h3 class="fr-title">${is_active ? 'Active Pick Lists' : 'Completed Pick Lists'} (${lists.length})</h3>
                            <p class="fr-subtitle">${is_active ? 'Open to view SKUs, Print sheet, or click Pack Now ↓' : 'Inspect completed Pick Lists, Orders & SKUs'}</p>
                        </div>
                        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                            <input type="text" id="pl-search-input" class="form-control" style="width:185px; border-radius:10px;"
                                placeholder="Search PL ID..." value="${search}">
                            <button class="fr-btn-ghost" id="btn-refresh-pl">↻</button>
                        </div>
                    </div>

                    <div class="fr-table-wrap">
                        <table class="fr-table">
                            <thead>
                                <tr>
                                    <th>Pick List ID</th>
                                    <th>Orders</th>
                                    <th>Qty</th><th>Packed By</th>
                                    <th>Status</th>
                                    <th>${is_active ? 'Created' : 'Completed'}</th>
                                    <th style="text-align:right;">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${rows || `<tr><td colspan="6" class="text-center text-muted py-4">No ${is_active ? 'active' : 'completed'} pick lists found.</td></tr>`}
                            </tbody>
                        </table>
                    </div>

                    ${open_panel_html}
                `);

                ws.find('#btn-refresh-pl').on('click', () => this.render_picklist_table(status, search));
                ws.find('#pl-search-input').on('keypress', (e) => {
                    if (e.which === 13) {
                        this.opened_pl = null;
                        this.render_picklist_table(status, $(e.currentTarget).val().trim());
                    }
                });

                ws.find('.open-pl-btn').on('click', (e) => {
                    const pl_name = $(e.currentTarget).data('pl');
                    this.opened_pl = (this.opened_pl && this.opened_pl.name === pl_name)
                        ? null
                        : (lists.find(x => x.name === pl_name) || null);
                    this.render_picklist_table(status, search);
                });

                ws.find('#btn-close-open-panel').on('click', () => {
                    this.opened_pl = null;
                    this.render_picklist_table(status, search);
                });

                ws.find('.print-pl-btn').on('click', (e) => {
                    const pl = $(e.currentTarget).data('pl');
                    window.open(`/printview?doctype=Pick%20List&name=${encodeURIComponent(pl)}&trigger_print=1&format=Wave%20Pick%20List`, '_blank');
                });

                ws.find('.pack-direct-btn').on('click', (e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    const pl = $(e.currentTarget).attr('data-pl');
                    this.load_pick_list_for_packing(pl, true);
                });
            }
        });
    }

    /* =========================================================================
       SECTION 2: PACK STATION (SCAN / ENTER PICK LIST ID OR DIRECT PACK)
       ========================================================================= */
    render_pack_section() {
        const ws = this.page.main.find('#pack-workspace');

        const scanner_bar = `
            <div class="fr-scanner-bar" id="scanner-box">
                <span style="font-size:18px;">🔫</span>
                <input type="text" id="scanner-input" class="fr-input"
                    placeholder="${this.pack_state ? 'Scan Item Barcode (or enter another PL-... ID)...' : 'Scan or enter Pick List ID (e.g. PL-00001)...'}" />
                <button class="fr-btn-primary" id="btn-submit-scan">Load</button>
                <button class="fr-btn-ghost" id="btn-cam">📷</button>
            </div>
        `;

        if (!this.pack_state) {
            ws.html(`
                ${scanner_bar}
                <div class="text-center py-3" style="color:#64748b; font-size:13px;">
                    Scan or enter a <strong>Pick List ID</strong> above, or click <strong>📦 Pack Now ↓</strong> in Active Pick Lists.
                </div>
            `);
            this.bind_pack_bar_events(ws);
            return;
        }

        const st = this.pack_state;
        const current_order = st.orders[this.active_order_idx];

        const total_req = current_order.items.reduce((acc, i) => acc + i.required_qty, 0);
        const total_scan = current_order.items.reduce((acc, i) => acc + i.scanned_qty, 0);
        const pct = total_req ? Math.round((total_scan / total_req) * 100) : 0;

        let celebration = st.all_packed ? `
            <div class="fr-celebrate">
                <div style="font-size:18px; font-weight:800;">🎉 ALL ORDERS IN ${st.pick_list} PACKED!</div>
                <div style="font-size:12.5px; opacity:0.95;">Assign Delivery Mode / Driver and print 4×6 Dispatch Labels & Invoices.</div>
            </div>
        ` : '';

        let order_pills = st.orders.map((o, idx) => `
            <button class="fr-order-pill ${idx === this.active_order_idx ? 'active' : ''} ${o.packed ? 'packed' : ''}" data-idx="${idx}">
                <div>
                    <div style="font-weight:800; font-size:13px;">${o.sales_order}</div>
                    <div style="font-size:11.5px; color:#64748b;">${o.customer_name}</div>
                </div>
                <span class="fr-badge ${o.packed ? 'fr-badge-green' : 'fr-badge-amber'}">
                    ${o.packed ? '✅ Packed' : '⏳ Pending'}
                </span>
            </button>
        `).join('');

        let handover_box = current_order.packed ? `
            <div class="fr-tracking-box">
                <div style="font-size:11px; font-weight:800; color:#4f46e5;">TRACKING ID</div>
                <div style="font-size:19px; font-weight:900; color:#0f172a; margin-bottom:2px;">${current_order.tracking_id}</div>
                <div style="font-size:12px; color:#059669; font-weight:700; margin-bottom:10px;">
                    ${current_order.delivery_mode}: ${current_order.delivery_man || 'Unassigned'}
                </div>

                <label style="font-size:11.5px; font-weight:700;">Delivery Mode</label>
                <select id="sel-del-mode" class="form-control" style="border-radius:10px; font-weight:600; margin-bottom:8px;">
                    <option value="In-House Delivery" ${current_order.delivery_mode === 'In-House Delivery' ? 'selected' : ''}>🚚 In-House Delivery</option>
                    <option value="Direct Customer Handover" ${current_order.delivery_mode === 'Direct Customer Handover' ? 'selected' : ''}>🤝 Direct Customer Handover</option>
                </select>

                <label style="font-size:11.5px; font-weight:700;">Delivery Man / Driver</label>
                <input type="text" id="inp-del-man" class="form-control" style="border-radius:10px; margin-bottom:10px;"
                    placeholder="Driver Name..." value="${current_order.delivery_man === 'Counter Handover' ? '' : (current_order.delivery_man || '')}">

                <div style="display:flex; flex-direction:column; gap:8px;">
                    <button class="fr-btn-amber" id="btn-save-handover" data-dn="${current_order.delivery_note}">
                        🏷️ Assign & Print A5/A6 Slip
                    </button>
                    <button class="fr-btn-primary" id="btn-print-invoice" data-dn="${current_order.delivery_note}">
                        🧾 Print Sales Invoice
                    </button> <button class="fr-btn-pack" id="btn-mark-delivered" style="margin-left:6px;">✅ Mark as Delivered</button>
                </div>
            </div>
        ` : `
            <div style="background:#fffbeb; border:1px solid #fde68a; border-radius:10px; padding:10px; font-size:12px; color:#92400e; font-weight:600; margin-top:10px;">
                🔒 Scan every item barcode to generate Tracking ID & unlock 4×6 label printing.
            </div>
        `;

        let sku_cards = current_order.items.map(it => {
            const done = it.scanned_qty >= it.required_qty;
            return `
                <div class="fr-sku-card ${done ? 'verified' : ''}">
                    <div>
                        <div style="font-weight:800; font-size:14.5px;">${it.item_code}</div>
                        <div style="font-size:13px; color:#334155;">${it.item_name}</div>
                        <span class="fr-badge" style="${this.get_zone_badge(it.zone)} margin-top:5px;">
                            📍 Zone: ${it.zone || '-'} • ${it.warehouse}
                        </span>
                    </div>
                    <div class="fr-qty-pill">
                        ${done ? '✓ ' : ''}${it.scanned_qty} / ${it.required_qty}
                    </div>
                </div>
            `;
        }).join('');

        ws.html(`
            ${scanner_bar}
            ${celebration}
            <div class="fr-pack-grid">
                <div class="fr-pack-col">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                        <span class="fr-badge fr-badge-amber">PICK LIST: ${st.pick_list}</span>
                        <button class="fr-btn-ghost" id="btn-clear-pack" style="padding:4px 9px;">Clear</button>
                    </div>
                    <div style="font-size:11px; font-weight:800; color:#64748b; text-transform:uppercase; margin-bottom:8px;">
                        Orders in Batch (${st.orders.length})
                    </div>
                    ${order_pills}
                    ${handover_box}
                </div>

                <div class="fr-pack-col" style="background:#ffffff;">
                    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                        <div>
                            <h4 class="fr-title">${current_order.customer_name}</h4>
                            <p class="fr-subtitle">Order: <strong>${current_order.sales_order}</strong></p>
                        </div>
                        <span class="fr-badge ${current_order.packed ? 'fr-badge-green' : 'fr-badge-blue'}" style="font-size:12.5px;">
                            ${total_scan} / ${total_req} Verified (${pct}%)
                        </span>
                    </div>

                    <div class="fr-progress-wrap"><div class="fr-progress-fill" style="width:${pct}%;"></div></div>

                    <div style="font-size:11px; font-weight:800; color:#64748b; text-transform:uppercase; margin-bottom:8px;">
                        SKUs to Scan (${current_order.items.length})
                    </div>
                    ${sku_cards}
                </div>
            </div>
        `);

        this.bind_pack_bar_events(ws);

        ws.find('.fr-order-pill').on('click', (e) => {
            this.active_order_idx = parseInt($(e.currentTarget).data('idx'));
            this.render_pack_section();
        });

        ws.find('#btn-clear-pack').on('click', () => {
            this.pack_state = null;
            this.render_pack_section();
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
                callback: (r) => {
                    this.feedback(true); if (r.message && r.message.fulfillment_status === 'Delivered') { frappe.show_alert({ message: 'Marked as Delivered', indicator: 'green' }); }
                    window.open(`/printview?doctype=Delivery%20Note&name=${encodeURIComponent(dn)}&trigger_print=1&format=Barcode%20Delivery%20Label`, '_blank');
                    this.load_pick_list_for_packing(this.pack_state.pick_list, false);
                    this.render_picklist_section();
                    this.render_insights_section();
                }
            });
        });
        $('#sel-del-mode').on('change', function() { $('#btn-save-handover').text($(this).val() === 'Direct Customer Handover' ? 'Mark Delivered & Print Slip' : 'Assign & Print A5/A6 Slip'); }); ws.find('#btn-mark-delivered').on('click', () => { frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.mark_as_delivered', args: { delivery_note: current_order.delivery_note, sales_order: current_order.sales_order }, callback: () => { this.feedback(true); frappe.show_alert({ message: 'Marked as Delivered', indicator: 'green' }); this.load_pick_list_for_packing(this.pack_state.pick_list, false); this.render_picklist_section(); this.render_insights_section(); } }); });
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

        ws.find('#scanner-input').focus();
    }

    bind_pack_bar_events(ws) {
        ws.find('#btn-submit-scan').on('click', () => {
            const input = ws.find('#scanner-input');
            const val = input.val().trim();
            input.val('');
            if (val) this.on_barcode(val);
        });

        ws.find('#btn-cam').on('click', () => {
            new frappe.ui.Scanner({
                dialog: true, multiple: true,
                on_scan: (d) => { if (d && d.decodedText) this.on_barcode(d.decodedText); }
            });
        });
    }

    on_barcode(code) {
        frappe.call({
            method: 'warehouse_barcode.warehouse_barcode.api.resolve_barcode',
            args: { barcode: code },
            callback: (r) => {
                const res = r.message;
                if (res.type === 'Pick List') {
                    this.load_pick_list_for_packing(res.name, true);
                    return;
                }
                if (this.pack_state && res.item) {
                    this.verify_scanned_item(res.item.name);
                } else {
                    this.feedback(false);
                    frappe.show_alert({ message: 'Scan or enter a Pick List ID first.', indicator: 'orange' });
                }
            },
            error: () => this.feedback(false)
        });
    }

    load_pick_list_for_packing(pick_list_name, scroll_to_pack = false) {
        frappe.call({
            method: 'warehouse_barcode.warehouse_barcode.api.get_pick_list_pack_state',
            args: { pick_list_name },
            callback: (r) => {
                if (!r.message || !r.message.orders) return;
                this.feedback(true);
                this.pack_state = r.message;
                const first_unpacked = this.pack_state.orders.findIndex(o => !o.packed);
                this.active_order_idx = first_unpacked >= 0 ? first_unpacked : 0;
                this.render_pack_section();
                if (scroll_to_pack) {
                    const el = document.getElementById('pack-section-anchor');
                    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
            }
        });
    }

    verify_scanned_item(item_code) {
        const order = this.pack_state.orders[this.active_order_idx];
        if (order.packed) {
            this.feedback(false);
            frappe.show_alert({ message: 'Order already packed!', indicator: 'orange' });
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
        this.render_pack_section();

        if (order.items.every(i => i.scanned_qty === i.required_qty)) {
                    if (this.is_finalizing) return;
                this.is_finalizing = true;
            frappe.call({
                method: 'warehouse_barcode.warehouse_barcode.api.finalize_packed_order',
                args: {
                    pick_list_name: this.pack_state.pick_list,
                    sales_order: order.sales_order,
                    scanned_items_json: JSON.stringify(order.items)
                },
                callback: (r) => {
                    this.is_finalizing = false;
                    this.feedback(true);
                    frappe.show_alert({ message: `Packed! Tracking: ${r.message.tracking_id}`, indicator: 'green' });
                    this.load_pick_list_for_packing(this.pack_state.pick_list, false);
                    this.render_picklist_section();
                    this.render_insights_section();
                },
                error: () => {
                    this.is_finalizing = false;
                },
                always: () => {
                    this.is_finalizing = false;
                }
            });
        }
    }

    /* =========================================================================
       SECTION 3: INSIGHTS DASHBOARD (DATE FILTERED KPI CARDS & DISPATCH LOG)
       ========================================================================= */
    render_insights_section() {
        const ws = this.page.main.find('#insights-workspace');
        ws.html(`<div class="text-center text-muted py-3">Loading FR BARCODE Insights...</div>`);

        frappe.call({
            method: 'warehouse_barcode.warehouse_barcode.api.get_insights_summary',
            args: { date_range: this.insight_range },
            callback: (r) => {
                const d = r.message || { to_pick: 0, picking: 0, packed: 0, dispatched: 0, recent_dispatches: [] };

                let log_rows = d.recent_dispatches.map(row => `
                    <tr>
                        <td><strong style="color:#4f46e5;">${row.custom_tracking_id || '-'}</strong></td>
                        <td>
                            <strong>${row.sales_order}</strong><br>
                            <small style="color:#64748b;">${row.customer_name}</small>
                        </td>
                        <td><span class="fr-badge fr-badge-blue">${parseInt(row.total_qty)} pcs</span></td><td>${row.custom_packed_by || '-'}</td>
                        <td>
                            <span class="fr-badge ${row.custom_delivery_man ? 'fr-badge-green' : 'fr-badge-amber'}">
                                ${row.custom_delivery_man ? `${row.custom_delivery_mode}: ${row.custom_delivery_man}` : 'Packed (Awaiting Driver)'}</span> <span class="fr-badge ${row.fulfillment_status === 'Delivered' ? 'fr-badge-green' : 'fr-badge-amber'}" style="margin-left:4px;">${row.fulfillment_status || 'Packed'}
                            </span>
                        </td>
                        <td style="text-align:right; white-space:nowrap;">
                            ${row.fulfillment_status !== 'Delivered' ? `<button class="fr-btn-pack mark-delivered-btn" data-dn="${row.name}" style="margin-right:4px;">Mark Delivered</button>` : ''}<button class="fr-btn-ghost ins-label-btn" data-dn="${row.name}">🏷️ 4×6</button>
                        </td>
                    </tr>
                `).join('');

                ws.html(`
                    <div class="fr-header-row">
                        <div>
                            <h3 class="fr-title">📊 Fulfillment Insights</h3>
                            <p class="fr-subtitle">Live warehouse pipeline & daily dispatch performance</p>
                        </div>
                        <div class="fr-date-pills">
                            <button class="fr-btn-ghost ins-range-btn ${this.insight_range === 'today' ? 'active' : ''}" data-range="today">Today</button>
                            <button class="fr-btn-ghost ins-range-btn ${this.insight_range === 'yesterday' ? 'active' : ''}" data-range="yesterday">Yesterday</button>
                            <button class="fr-btn-ghost ins-range-btn ${this.insight_range === 'week' ? 'active' : ''}" data-range="week">Last 7 Days</button>
                            <button class="fr-btn-ghost ins-range-btn ${this.insight_range === 'all' ? 'active' : ''}" data-range="all">All Time</button>
                        </div>
                    </div>

                    <div class="fr-kpi-grid">
                        <div class="fr-kpi-card" style="background:linear-gradient(135deg,#f59e0b,#ea580c);">
                            <div class="fr-kpi-val">${d.to_pick}</div>
                            <div class="fr-kpi-lbl">📦 To Be Picked</div>
                        </div>
                        <div class="fr-kpi-card" style="background:linear-gradient(135deg,#4f46e5,#6366f1);">
                            <div class="fr-kpi-val">${d.picking}</div>
                            <div class="fr-kpi-lbl">📋 In Picking</div>
                        </div>
                        <div class="fr-kpi-card" style="background:linear-gradient(135deg,#059669,#10b981);">
                            <div class="fr-kpi-val">${d.packed}</div>
                            <div class="fr-kpi-lbl">✅ Packed</div>
                        </div>
                        <div class="fr-kpi-card" style="background:linear-gradient(135deg,#0f172a,#334155);">
                            <div class="fr-kpi-val">${d.dispatched}</div>
                            <div class="fr-kpi-lbl">🚚 Dispatched</div>
                        </div> <div class="fr-kpi-card" style="background:linear-gradient(135deg,#0284c7,#0369a1);"><div class="fr-kpi-val">${d.delivered || 0}</div><div class="fr-kpi-lbl">📦 Delivered</div></div>
                    </div>

                    <div class="fr-table-wrap">
                        <table class="fr-table">
                            <thead>
                                <tr>
                                    <th>Tracking ID</th>
                                    <th>Order & Customer</th>
                                    <th>Qty</th><th>Packed By</th>
                                    <th>Dispatch Status</th>
                                    <th style="text-align:right;">Label</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${log_rows || '<tr><td colspan="5" class="text-center text-muted py-3">No packed or dispatched orders in this date range.</td></tr>'}
                            </tbody>
                        </table>
                    </div>
                `);

                ws.find('.ins-range-btn').on('click', (e) => {
                    this.insight_range = $(e.currentTarget).data('range');
                    this.render_insights_section();
                });

                ws.find('.mark-delivered-btn').on('click', (e) => { const dn = $(e.currentTarget).data('dn'); frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.mark_as_delivered', args: { delivery_note: dn }, callback: () => { this.feedback(true); frappe.show_alert({ message: 'Marked as Delivered', indicator: 'green' }); this.render_insights_section(); } }); }); ws.find('.ins-label-btn').on('click', (e) => {
                    const dn = $(e.currentTarget).data('dn');
                    window.open(`/printview?doctype=Delivery%20Note&name=${encodeURIComponent(dn)}&trigger_print=1&format=Barcode%20Delivery%20Label`, '_blank');
                });
            }
        });
    }
}
