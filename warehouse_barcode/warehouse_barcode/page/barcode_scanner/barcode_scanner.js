frappe.pages['barcode-scanner'].on_page_load = function(wrapper) {
    let page = frappe.ui.make_app_page({
        parent: wrapper,
        title: 'Warehouse Hub',
        single_column: true
    });
    $(wrapper).find('.page-head').hide();
    new AmazonSmartHubApp(page);
};

class AmazonSmartHubApp {
    constructor(page) {
        this.page = page;
        this.pl_tab = 'create_picklist'; // 'create_picklist' | 'active_picklists' | 'completed_picklists'
        this.selected_orders = new Set();
        this.opened_pl = null; // Currently opened Pick List object for modal/drawer view
        this.pack_state = null;
        this.active_order_idx = 0;

        this.inject_styles();
        this.setup_layout();
        this.bind_events();
        this.render_picklist_section();
        this.render_pack_section();
    }

    get_zone_badge(zone) {
        const z = (zone || '').toUpperCase();
        if (z.includes('A')) return 'background:#e0e7ff; color:#3730a3; border:1px solid #c7d2fe;';
        if (z.includes('B')) return 'background:#fef3c7; color:#92400e; border:1px solid #fde68a;';
        if (z.includes('C')) return 'background:#ccfbf1; color:#115e59; border:1px solid #99f6e4;';
        return 'background:#f1f5f9; color:#334155; border:1px solid #cbd5e1;';
    }

    inject_styles() {
        if ($('#wb-amz-smarthub-css').length) return;
        $('head').append(`
            <style id="wb-amz-smarthub-css">
                .amz-shell {
                    background: #eef2f6;
                    min-height: calc(100vh - 60px);
                    padding: 16px 20px 36px 20px;
                    font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
                    color: #0f172a;
                }
                .amz-container { max-width: 1220px; margin: 0 auto; }

                /* SmartHub Top Bar */
                .amz-topbar {
                    background: #131921;
                    color: #fff; border-radius: 12px; padding: 14px 20px; margin-bottom: 16px;
                    display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;
                    border-bottom: 3px solid #ff9900;
                    box-shadow: 0 6px 18px rgba(19, 25, 33, 0.16);
                }
                .amz-topbar h2 { margin: 0; font-size: 19px; font-weight: 800; letter-spacing: -0.01em; }
                .amz-topbar h2 span { color: #ff9900; }
                .amz-topbar p { margin: 2px 0 0 0; font-size: 12px; color: #cbd5e1; }
                .amz-status-pill { background: rgba(16, 185, 129, 0.18); border: 1px solid #10b981; color: #6ee7b7; padding: 5px 12px; border-radius: 999px; font-size: 12px; font-weight: 700; }

                /* Section Cards */
                .amz-section {
                    background: #ffffff;
                    border: 1px solid #d5d9d9;
                    border-radius: 12px;
                    box-shadow: 0 2px 8px rgba(15, 23, 42, 0.05);
                    margin-bottom: 20px;
                    overflow: hidden;
                }

                /* TOP SECTION: HORIZONTAL PICK LIST MENU BAR */
                .amz-htab-bar {
                    background: #232f3e;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    flex-wrap: wrap;
                    padding: 0 14px;
                    gap: 8px;
                }
                .amz-htabs {
                    display: flex;
                    align-items: center;
                    gap: 4px;
                    overflow-x: auto;
                }
                .amz-htab-btn {
                    background: transparent;
                    border: none;
                    border-bottom: 3px solid transparent;
                    color: #e2e8f0;
                    padding: 13px 18px;
                    font-size: 13.5px;
                    font-weight: 700;
                    cursor: pointer;
                    white-space: nowrap;
                    transition: all 0.15s ease;
                }
                .amz-htab-btn:hover { color: #ffffff; background: rgba(255,255,255,0.06); }
                .amz-htab-btn.active {
                    color: #ff9900;
                    border-bottom-color: #ff9900;
                    background: rgba(255, 153, 0, 0.08);
                }

                .amz-section-body { padding: 18px 20px; }
                .amz-header-row { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 14px; }
                .amz-title { font-size: 17px; font-weight: 800; margin: 0; color: #0f1111; }
                .amz-subtitle { font-size: 12.5px; color: #565959; margin: 2px 0 0 0; }

                /* Horizontal Data Tables */
                .amz-table-wrap { overflow-x: auto; border: 1px solid #d5d9d9; border-radius: 8px; }
                .amz-table { width: 100%; border-collapse: collapse; text-align: left; }
                .amz-table th {
                    background: #f0f2f2; font-size: 11.5px; text-transform: uppercase; letter-spacing: 0.03em;
                    color: #374151; font-weight: 800; padding: 10px 14px; border-bottom: 1px solid #d5d9d9; white-space: nowrap;
                }
                .amz-table td { padding: 11px 14px; font-size: 13.5px; border-bottom: 1px solid #e7e7e7; vertical-align: middle; }
                .amz-table tr.amz-row:hover { background: #f7fafa; }
                .amz-table tr.amz-row.selected { background: #fef8e7; }
                .amz-chk { width: 17px; height: 17px; accent-color: #e47911; cursor: pointer; }

                /* Opened Pick List Detail Panel (Orders + SKUs + Item Names) */
                .amz-open-panel {
                    margin-top: 16px;
                    background: #f7fafa;
                    border: 2px solid #232f3e;
                    border-radius: 10px;
                    padding: 16px;
                }
                .amz-open-header {
                    display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;
                    padding-bottom: 12px; margin-bottom: 12px; border-bottom: 1px solid #d5d9d9;
                }
                .amz-order-box {
                    background: #ffffff; border: 1px solid #d5d9d9; border-radius: 8px; padding: 12px; margin-bottom: 10px;
                }
                .amz-subtable { width: 100%; border-collapse: collapse; margin-top: 8px; }
                .amz-subtable th { background: #f0f2f2; font-size: 11px; color: #374151; padding: 7px 10px; border-bottom: 1px solid #d5d9d9; }
                .amz-subtable td { padding: 8px 10px; font-size: 12.5px; border-bottom: 1px solid #eeeeee; }

                /* SmartHub Buttons */
                .amz-btn-orange { background: linear-gradient(to bottom, #f7dfa5, #f0c14b); border: 1px solid #a88734; color: #111; border-radius: 8px; padding: 8px 16px; font-weight: 700; font-size: 13px; cursor: pointer; }
                .amz-btn-orange:hover { background: linear-gradient(to bottom, #f5d78e, #eeb933); }
                .amz-btn-pack { background: #067d62; border: 1px solid #05634d; color: #fff; border-radius: 8px; padding: 7px 14px; font-weight: 700; font-size: 12.5px; cursor: pointer; white-space: nowrap; }
                .amz-btn-pack:hover { background: #056851; }
                .amz-btn-secondary { background: #ffffff; border: 1px solid #d5d9d9; color: #0f1111; border-radius: 8px; padding: 7px 12px; font-weight: 600; font-size: 12.5px; cursor: pointer; white-space: nowrap; }
                .amz-btn-secondary:hover { background: #f7fafa; }
                .amz-btn-secondary.active-open { background: #232f3e; color: #ff9900; border-color: #232f3e; }
                .amz-btn-blue { background: #1d4ed8; border: 1px solid #1e40af; color: #fff; border-radius: 8px; padding: 9px 14px; font-weight: 700; font-size: 12.5px; cursor: pointer; }

                .amz-badge { display: inline-block; padding: 2px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 700; }
                .amz-badge-amber { background: #fef3c7; color: #92400e; border: 1px solid #fde68a; }
                .amz-badge-green { background: #d1fae5; color: #065f46; border: 1px solid #a7f3d0; }
                .amz-badge-blue { background: #dbeafe; color: #1e40af; border: 1px solid #bfdbfe; }

                /* BOTTOM SECTION: DEDICATED PACK STATION */
                .amz-pack-header {
                    background: #131921; color: #fff; padding: 12px 18px;
                    display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;
                    border-bottom: 3px solid #067d62;
                }
                .amz-pack-header h3 { margin: 0; font-size: 16px; font-weight: 800; }
                .amz-scanner-bar {
                    background: #f7fafa; border: 2px solid #94a3b8; border-radius: 10px;
                    padding: 9px 14px; display: flex; align-items: center; gap: 10px; margin-bottom: 16px;
                }
                .amz-scanner-bar:focus-within { border-color: #ff9900; box-shadow: 0 0 0 3px rgba(255, 153, 0, 0.22); }
                .amz-scanner-bar.flash-ok { border-color: #10b981 !important; background: #ecfdf5 !important; }
                .amz-scanner-bar.flash-err { border-color: #f43f5e !important; background: #fff1f2 !important; }
                .amz-input { border: none !important; outline: none !important; box-shadow: none !important; font-size: 15px; font-weight: 700; width: 100%; background: transparent; color: #0f1111; }

                /* Vertical Split Layout inside Pack Section */
                .amz-pack-grid { display: grid; grid-template-columns: 350px 1fr; gap: 16px; align-items: start; }
                @media (max-width: 820px) { .amz-pack-grid { grid-template-columns: 1fr; } }
                .amz-pack-col { background: #f8fafc; border: 1px solid #d5d9d9; border-radius: 10px; padding: 14px; }

                .amz-order-pill {
                    width: 100%; text-align: left; padding: 10px 12px; border-radius: 8px;
                    border: 1.5px solid #cbd5e1; background: #fff; margin-bottom: 8px; cursor: pointer;
                    display: flex; justify-content: space-between; align-items: center;
                }
                .amz-order-pill.active { border-color: #131921; background: #fffbeb; }
                .amz-order-pill.packed { border-color: #067d62; background: #ecfdf5; }

                .amz-progress-wrap { height: 9px; background: #e2e8f0; border-radius: 999px; overflow: hidden; margin: 10px 0 14px 0; }
                .amz-progress-fill { height: 100%; background: linear-gradient(90deg, #ff9900, #067d62); transition: width 0.3s ease; }

                .amz-sku-card {
                    display: flex; align-items: center; justify-content: space-between; gap: 12px;
                    padding: 12px 14px; border-radius: 8px; border: 1.5px solid #cbd5e1;
                    margin-bottom: 8px; background: #fff;
                }
                .amz-sku-card.verified { border-color: #067d62; background: #ecfdf5; }
                .amz-qty-pill { font-size: 14px; font-weight: 800; padding: 6px 12px; border-radius: 999px; background: #fef3c7; color: #92400e; white-space: nowrap; }
                .amz-sku-card.verified .amz-qty-pill { background: #067d62; color: #fff; }
                .amz-tracking-box { background: #fff; border: 2px dashed #232f3e; border-radius: 8px; padding: 12px; margin-top: 12px; }
                .amz-celebrate { background: #067d62; color: #fff; border-radius: 8px; padding: 12px 16px; text-align: center; margin-bottom: 14px; }
            </style>
        `);
    }

    setup_layout() {
        this.page.main.html(`
            <div class="amz-shell">
                <div class="amz-container">
                    <!-- TOP HEADER -->
                    <div class="amz-topbar">
                        <div>
                            <h2>⚡ Warehouse <span>SmartHub</span></h2>
                            <p>Pick List Management (Top) • Direct Scan-to-Pack Station (Below)</p>
                        </div>
                        <div class="amz-status-pill">🟢 SCANNER READY</div>
                    </div>

                    <!-- TOP SECTION: HORIZONTAL PICK LIST MENU -->
                    <div class="amz-section">
                        <div class="amz-htab-bar">
                            <div class="amz-htabs">
                                <button class="amz-htab-btn active" data-pltab="create_picklist">📦 Create Pick List</button>
                                <button class="amz-htab-btn" data-pltab="active_picklists">📋 Active Pick Lists</button>
                                <button class="amz-htab-btn" data-pltab="completed_picklists">✅ Completed Pick Lists</button>
                            </div>
                            <span style="color:#94a3b8; font-size:12px; font-weight:600;">Pick List Operations</span>
                        </div>
                        <div class="amz-section-body" id="picklist-workspace"></div>
                    </div>

                    <!-- BOTTOM SECTION: PACK STATION (SCAN / ENTER PICK LIST ID OR CLICK PACK NOW ABOVE) -->
                    <div class="amz-section" id="pack-section-anchor">
                        <div class="amz-pack-header">
                            <h3>🏷️ Pack Station — Scan or Enter Pick List ID</h3>
                            <span style="font-size:12px; color:#cbd5e1;">Click <strong>Pack Now →</strong> in Active Pick Lists above or scan PL barcode below</span>
                        </div>
                        <div class="amz-section-body" id="pack-workspace"></div>
                    </div>
                </div>
            </div>
        `);

        this.page.main.find('.amz-htab-btn').on('click', (e) => {
            this.pl_tab = $(e.currentTarget).data('pltab');
            this.opened_pl = null;
            this.page.main.find('.amz-htab-btn').removeClass('active');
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
       TOP SECTION RENDERER (CREATE / ACTIVE / COMPLETED PICK LISTS)
       ========================================================================= */
    render_picklist_section() {
        if (this.pl_tab === 'create_picklist') this.render_create_picklist();
        else if (this.pl_tab === 'active_picklists') this.render_picklist_table('active');
        else this.render_picklist_table('completed');
    }

    render_create_picklist() {
        const ws = this.page.main.find('#picklist-workspace');
        this.selected_orders.clear();
        ws.html(`<div class="text-center text-muted py-4">Loading Ready to Deliver orders...</div>`);

        frappe.call({
            method: 'warehouse_barcode.warehouse_barcode.api.get_ready_orders',
            callback: (r) => {
                const orders = r.message || [];
                if (!orders.length) {
                    ws.html(`
                        <div class="text-center py-4">
                            <h4 class="amz-title">No Orders Waiting to Pick</h4>
                            <p class="amz-subtitle">All Ready to Deliver Sales Orders have been assigned to Pick Lists.</p>
                            <button class="amz-btn-secondary" style="margin-top:10px;" id="btn-jump-active">View Active Pick Lists →</button>
                        </div>
                    `);
                    ws.find('#btn-jump-active').on('click', () => {
                        this.page.main.find('.amz-htab-btn[data-pltab="active_picklists"]').click();
                    });
                    return;
                }

                let rows = orders.map(o => `
                    <tr class="amz-row" data-so="${o.name}">
                        <td style="width:36px;"><input type="checkbox" class="amz-chk so-chk" value="${o.name}"></td>
                        <td><strong>${o.name}</strong></td>
                        <td>${o.customer_name}</td>
                        <td>${o.transaction_date}</td>
                        <td><span class="amz-badge amz-badge-blue">${parseInt(o.total_qty)} pcs</span></td>
                        <td style="text-align:right;">
                            <button class="amz-btn-secondary single-pick-btn" data-so="${o.name}">Create Pick List →</button>
                        </td>
                    </tr>
                `).join('');

                ws.html(`
                    <div class="amz-header-row">
                        <div>
                            <h3 class="amz-title">Create Pick List (${orders.length} Orders Ready)</h3>
                            <p class="amz-subtitle">Select one or more Sales Orders and click <strong>Create Pick List</strong></p>
                        </div>
                        <div style="display:flex; gap:8px; align-items:center;">
                            <button class="amz-btn-secondary" id="btn-select-all">✓ Select All</button>
                            <button class="amz-btn-orange" id="btn-wave-pick">
                                ⚡ Create Pick List (<span id="sel-count">0</span>)
                            </button>
                        </div>
                    </div>
                    <div class="amz-table-wrap">
                        <table class="amz-table">
                            <thead>
                                <tr>
                                    <th></th>
                                    <th>Order ID</th>
                                    <th>Customer</th>
                                    <th>Order Date</th>
                                    <th>Total Qty</th>
                                    <th style="text-align:right;">Action</th>
                                </tr>
                            </thead>
                            <tbody>${rows}</tbody>
                        </table>
                    </div>
                `);

                const updateCount = () => ws.find('#sel-count').text(this.selected_orders.size);

                ws.find('tr.amz-row').on('click', (e) => {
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
                    this.create_pick_list_action([$(e.currentTarget).data('so')]);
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
                const pl_name = r.message;
                this.feedback(true);
                frappe.show_alert({ message: `Pick List ${pl_name} created!`, indicator: 'green' });
                window.open(`/printview?doctype=Pick%20List&name=${encodeURIComponent(pl_name)}&trigger_print=1&format=Wave%20Pick%20List`, '_blank');
                this.page.main.find('.amz-htab-btn[data-pltab="active_picklists"]').click();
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
                        <tr class="amz-row ${is_opened ? 'selected' : ''}">
                            <td><strong style="color:#0f1111;">${pl.name}</strong></td>
                            <td>
                                <strong>${pl.orders_count} Order(s)</strong><br>
                                <small style="color:#565959;">${pl.orders.map(o => o.sales_order).join(', ')}</small>
                            </td>
                            <td><span class="amz-badge amz-badge-blue">${pl.total_qty} pcs</span></td>
                            <td>
                                <span class="amz-badge ${pl.packed_count === pl.orders_count ? 'amz-badge-green' : 'amz-badge-amber'}">
                                    ${pl.packed_count} / ${pl.orders_count} Packed
                                </span>
                            </td>
                            <td>
                                <div style="font-size:12.5px;">${is_active ? pl.creation : pl.completed_on}</div>
                                <small style="color:#565959;">by ${pl.created_by}</small>
                            </td>
                            <td style="text-align:right; white-space:nowrap;">
                                <button class="amz-btn-secondary open-pl-btn ${is_opened ? 'active-open' : ''}" data-pl="${pl.name}">
                                    ${is_opened ? '📂 Opened' : '📂 Open'}
                                </button>
                                <button class="amz-btn-secondary print-pl-btn" data-pl="${pl.name}">
                                    🖨️ Print
                                </button>
                                ${is_active ? `
                                    <button class="amz-btn-pack pack-direct-btn" data-pl="${pl.name}">
                                        📦 Pack Now ↓
                                    </button>
                                ` : ''}
                            </td>
                        </tr>
                    `;
                }).join('');

                // Build Opened Pick List Panel (Shows Orders, SKUs, Item Names & Qty)
                let open_panel_html = '';
                if (this.opened_pl) {
                    const pl = this.opened_pl;
                    let orders_cards = pl.orders.map(ord => {
                        let sku_rows = ord.items.map(it => `
                            <tr>
                                <td><span class="amz-badge" style="${this.get_zone_badge(it.zone)}">${it.zone}</span></td>
                                <td><strong>${it.item_code}</strong></td>
                                <td>${it.item_name}</td>
                                <td>${it.warehouse}</td>
                                <td><strong>${it.qty} pcs</strong></td>
                            </tr>
                        `).join('');

                        return `
                            <div class="amz-order-box">
                                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                                    <div>
                                        <strong style="font-size:14px;">Order: ${ord.sales_order}</strong>
                                        <span style="color:#565959; font-size:13px;"> • Customer: ${ord.customer_name}</span>
                                    </div>
                                    <div>
                                        ${ord.packed
                                            ? `<span class="amz-badge amz-badge-green">✅ Packed • Tracking: ${ord.tracking_id}</span>`
                                            : `<span class="amz-badge amz-badge-amber">⏳ Pending Pack</span>`
                                        }
                                    </div>
                                </div>
                                <table class="amz-subtable">
                                    <thead>
                                        <tr>
                                            <th>Zone</th>
                                            <th>SKU / Item Code</th>
                                            <th>Item Name</th>
                                            <th>Warehouse</th>
                                            <th>Qty</th>
                                        </tr>
                                    </thead>
                                    <tbody>${sku_rows}</tbody>
                                </table>
                            </div>
                        `;
                    }).join('');

                    open_panel_html = `
                        <div class="amz-open-panel">
                            <div class="amz-open-header">
                                <div>
                                    <h4 class="amz-title">📂 Pick List Details: ${pl.name}</h4>
                                    <p class="amz-subtitle">${pl.orders_count} Orders • ${pl.total_qty} Total Units</p>
                                </div>
                                <div style="display:flex; gap:8px; align-items:center;">
                                    <button class="amz-btn-secondary print-pl-btn" data-pl="${pl.name}">🖨️ Print Pick List</button>
                                    ${is_active ? `<button class="amz-btn-pack pack-direct-btn" data-pl="${pl.name}">📦 Pack Now ↓</button>` : ''}
                                    <button class="amz-btn-secondary" id="btn-close-open-panel">✕ Close</button>
                                </div>
                            </div>
                            ${orders_cards}
                        </div>
                    `;
                }

                ws.html(`
                    <div class="amz-header-row">
                        <div>
                            <h3 class="amz-title">${is_active ? 'Active Pick Lists' : 'Completed Pick Lists'} (${lists.length})</h3>
                            <p class="amz-subtitle">
                                ${is_active
                                    ? 'Click <strong>Open</strong> to view Orders & SKUs, <strong>Print</strong> for warehouse sheet, or <strong>Pack Now ↓</strong> to load into the Pack Station below'
                                    : 'Click <strong>Open</strong> to inspect Orders, SKUs & Item Names, or <strong>Print</strong>'}
                            </p>
                        </div>
                        <div style="display:flex; gap:8px; align-items:center;">
                            <input type="text" id="pl-search-input" class="form-control" style="width:200px; border-radius:8px;"
                                placeholder="Search Pick List ID..." value="${search}">
                            <button class="amz-btn-secondary" id="btn-refresh-pl">↻ Refresh</button>
                        </div>
                    </div>

                    <div class="amz-table-wrap">
                        <table class="amz-table">
                            <thead>
                                <tr>
                                    <th>Pick List ID</th>
                                    <th>Orders</th>
                                    <th>Total Qty</th>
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
                    if (this.opened_pl && this.opened_pl.name === pl_name) {
                        this.opened_pl = null;
                    } else {
                        this.opened_pl = lists.find(x => x.name === pl_name) || null;
                    }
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
                    const pl = $(e.currentTarget).data('pl');
                    this.feedback(true);
                    this.load_pick_list_for_packing(pl, true);
                });
            }
        });
    }

    /* =========================================================================
       BOTTOM SECTION RENDERER: PACK STATION (SCAN / ENTER PICK LIST ID)
       ========================================================================= */
    render_pack_section() {
        const ws = this.page.main.find('#pack-workspace');

        const scanner_bar = `
            <div class="amz-scanner-bar" id="scanner-box">
                <span style="font-size:18px;">🔫</span>
                <input type="text" id="scanner-input" class="amz-input"
                    placeholder="${this.pack_state ? 'Scan Item Barcode (or scan/enter another Pick List ID)...' : 'Scan or enter Pick List ID (e.g. PL-00001) and press Enter...'}" />
                <button class="amz-btn-orange" id="btn-submit-scan">Enter / Load</button>
                <button class="amz-btn-secondary" id="btn-cam">📷 Camera</button>
            </div>
        `;

        if (!this.pack_state) {
            ws.html(`
                ${scanner_bar}
                <div class="text-center py-3" style="color:#565959; font-size:13.5px;">
                    Enter or scan a <strong>Pick List ID</strong> above, or click <strong>📦 Pack Now ↓</strong> on any row in <strong>Active Pick Lists</strong>.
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
            <div class="amz-celebrate">
                <div style="font-size:18px; font-weight:800;">🎉 ALL ORDERS IN ${st.pick_list} PACKED!</div>
                <div style="font-size:12.5px; opacity:0.95;">Assign Delivery Mode / Driver and print 4×6 Dispatch Labels & Sales Invoices.</div>
            </div>
        ` : '';

        let order_pills = st.orders.map((o, idx) => `
            <button class="amz-order-pill ${idx === this.active_order_idx ? 'active' : ''} ${o.packed ? 'packed' : ''}" data-idx="${idx}">
                <div>
                    <div style="font-weight:800; font-size:13px;">${o.sales_order}</div>
                    <div style="font-size:11.5px; color:#565959;">${o.customer_name}</div>
                </div>
                <span class="amz-badge ${o.packed ? 'amz-badge-green' : 'amz-badge-amber'}">
                    ${o.packed ? '✅ Packed' : '⏳ Pending'}
                </span>
            </button>
        `).join('');

        let handover_box = current_order.packed ? `
            <div class="amz-tracking-box">
                <div style="font-size:11px; font-weight:800; color:#565959;">TRACKING ID</div>
                <div style="font-size:18px; font-weight:900; color:#0f1111; margin-bottom:2px;">${current_order.tracking_id}</div>
                <div style="font-size:12px; color:#067d62; font-weight:700; margin-bottom:10px;">
                    ${current_order.delivery_mode}: ${current_order.delivery_man || 'Unassigned'}
                </div>

                <label style="font-size:11.5px; font-weight:700;">Delivery Mode</label>
                <select id="sel-del-mode" class="form-control" style="border-radius:8px; font-weight:600; margin-bottom:8px;">
                    <option value="In-House Delivery" ${current_order.delivery_mode === 'In-House Delivery' ? 'selected' : ''}>🚚 In-House Delivery</option>
                    <option value="Direct Customer Handover" ${current_order.delivery_mode === 'Direct Customer Handover' ? 'selected' : ''}>🤝 Direct Customer Handover</option>
                </select>

                <label style="font-size:11.5px; font-weight:700;">Delivery Man / Driver</label>
                <input type="text" id="inp-del-man" class="form-control" style="border-radius:8px; margin-bottom:10px;"
                    placeholder="Enter Driver Name..." value="${current_order.delivery_man === 'Counter Handover' ? '' : (current_order.delivery_man || '')}">

                <div style="display:flex; flex-direction:column; gap:8px;">
                    <button class="amz-btn-orange" id="btn-save-handover" data-dn="${current_order.delivery_note}">
                        🏷️ Assign & Print 4×6 Label
                    </button>
                    <button class="amz-btn-blue" id="btn-print-invoice" data-dn="${current_order.delivery_note}">
                        🧾 Print Sales Invoice
                    </button>
                </div>
            </div>
        ` : `
            <div style="background:#fef8e7; border:1px solid #f0c14b; border-radius:8px; padding:10px; font-size:12px; color:#7c4a03; font-weight:600; margin-top:10px;">
                🔒 Scan every item barcode on the right to generate Tracking ID & unlock label printing.
            </div>
        `;

        let sku_cards = current_order.items.map(it => {
            const done = it.scanned_qty >= it.required_qty;
            return `
                <div class="amz-sku-card ${done ? 'verified' : ''}">
                    <div>
                        <div style="font-weight:800; font-size:14.5px;">${it.item_code}</div>
                        <div style="font-size:13px; color:#374151;">${it.item_name}</div>
                        <span class="amz-badge" style="${this.get_zone_badge(it.zone)} margin-top:5px;">
                            📍 Zone: ${it.zone || '-'} • ${it.warehouse}
                        </span>
                    </div>
                    <div class="amz-qty-pill">
                        ${done ? '✓ ' : ''}${it.scanned_qty} / ${it.required_qty}
                    </div>
                </div>
            `;
        }).join('');

        ws.html(`
            ${scanner_bar}
            ${celebration}
            <div class="amz-pack-grid">
                <!-- LEFT COLUMN: ORDERS IN THIS PICK LIST -->
                <div class="amz-pack-col">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                        <span class="amz-badge amz-badge-amber">PICK LIST: ${st.pick_list}</span>
                        <button class="amz-btn-secondary" id="btn-clear-pack" style="padding:4px 9px;">Clear</button>
                    </div>
                    <div style="font-size:11.5px; font-weight:800; color:#565959; text-transform:uppercase; margin-bottom:8px;">
                        Orders to Pack (${st.orders.length})
                    </div>
                    ${order_pills}
                    ${handover_box}
                </div>

                <!-- RIGHT COLUMN: ITEMS TO SCAN -->
                <div class="amz-pack-col" style="background:#ffffff;">
                    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                        <div>
                            <h4 class="amz-title">${current_order.customer_name}</h4>
                            <p class="amz-subtitle">Order: <strong>${current_order.sales_order}</strong></p>
                        </div>
                        <span class="amz-badge ${current_order.packed ? 'amz-badge-green' : 'amz-badge-blue'}" style="font-size:12.5px;">
                            ${total_scan} / ${total_req} Verified (${pct}%)
                        </span>
                    </div>

                    <div class="amz-progress-wrap"><div class="amz-progress-fill" style="width:${pct}%;"></div></div>

                    <div style="font-size:11.5px; font-weight:800; color:#565959; text-transform:uppercase; margin-bottom:8px;">
                        SKUs to Scan (${current_order.items.length})
                    </div>
                    ${sku_cards}
                </div>
            </div>
        `);

        this.bind_pack_bar_events(ws);

        ws.find('.amz-order-pill').on('click', (e) => {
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
                callback: () => {
                    this.feedback(true);
                    window.open(`/printview?doctype=Delivery%20Note&name=${encodeURIComponent(dn)}&trigger_print=1&format=Dispatch%20Label%204x6`, '_blank');
                    this.load_pick_list_for_packing(this.pack_state.pick_list, false);
                    this.render_picklist_section();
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
                    this.feedback(true);
                    this.load_pick_list_for_packing(res.name, true);
                    return;
                }
                if (this.pack_state && res.item) {
                    this.verify_scanned_item(res.item.name);
                } else {
                    this.feedback(false);
                    frappe.show_alert({ message: 'Scan or enter a Pick List ID first before scanning items.', indicator: 'orange' });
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
            frappe.show_alert({ message: 'Order already packed! Select an unpacked order on the left.', indicator: 'orange' });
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
                    this.load_pick_list_for_packing(this.pack_state.pick_list, false);
                    this.render_picklist_section();
                }
            });
        }
    }
}
