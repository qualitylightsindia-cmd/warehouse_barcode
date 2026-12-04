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
        this.insight_range = 'today'; this.insight_from = frappe.datetime.get_today(); this.insight_to = frappe.datetime.get_today(); // 'today' | 'yesterday' | 'week' | 'all'
this.app_mode = 'home';
this.drawer_open = false;
this.receipt_tab = 'receive_po';
this.adj_tab = 'bin_transfer';
this.warehouses = [];
this.active_po = null;
this.putaway_items = [];
this.transfer_items = [];
this.count_items = [];
this.blind_count = false;
this.damage_items = [];
        this.settings = { default_receiving_warehouse: '', lock_receiving_warehouse: true, enable_dispatch: true, enable_receipt: true, enable_adjustment: true, enable_returns: true, enable_qty_multiplier: true, enable_auto_advance: true, enable_undo_scan: true, enable_blind_count_default: false, enable_manager_only_adjustments: false, enable_courier_awb: true, enable_whatsapp_share: true, enable_staff_leaderboard: true, default_print_size: 'A5/A6', enable_compact_mode: false , enable_sound: true, enable_handheld_mode: false, enable_short_pick: true, enable_batch_serial: true, enable_box_weight: true, enable_manager_approval_queue: true, enable_credit_note_button: true, enable_sla_tracking: true, enable_low_stock_alerts: true, enable_cod_tracking: true, assigned_warehouses: '', enable_high_contrast: false, enable_duplicate_scan_guard: true, enable_bin_scan_verify: false, over_receipt_tolerance_pct: 0, hide_costs_for_staff: false};
        this.is_admin = false;
        this.print_size = 'A5/A6';
        this.last_scan = null;
        this.blind_count_toggled = false;
        this.return_dn = null;
        this.return_items = []; this.nav_tab = 'dashboard'; this.tree_open = { moves: true, stock: false, more: false }; this.moves_sub = 'pick'; this.dash_order_filter = 'All'; this.dash_order_search = ''; this.stock_sub = 'inventory'; this.more_sub = 'labels'; this.dark_mode = localStorage.getItem('fr_dark_mode') === '1'; this.scan_history = JSON.parse(localStorage.getItem('fr_scan_history') || '[]'); this.lookup_product = null; this.active_warehouse = ''; this.last_scan_ts = 0; this.last_scan_code = '';
                this.ui_mode = localStorage.getItem('fr_ui_mode') || (window.innerWidth < 860 ? 'mobile' : 'web');
        this.inject_styles();
        this.dash_order_page = 1; this.dash_order_page_size = 10;
        this.setup_layout();
        this.bind_events();
        this.init();
    }

    get_zone_badge(zone) {
        const z = (zone || '').toUpperCase();
        if (z.includes('A')) return 'background:#eef2ff; color:#3730a3; border:1px solid #c7d2fe;';
        if (z.includes('B')) return 'background:#fef3c7; color:#92400e; border:1px solid #fde68a;';
        if (z.includes('C')) return 'background:#ccfbf1; color:#115e59; border:1px solid #99f6e4;';
        return 'background:#f1f5f9; color:#334155; border:1px solid #cbd5e1;';
    }
    render_thumb(img, size = 32) { if (img) return `<img src="${frappe.utils.escape_html(img)}" style="width:${size}px;height:${size}px;object-fit:cover;border-radius:6px;border:1px solid #cbd5e1;flex-shrink:0;vertical-align:middle;margin-right:8px;">`; return `<span style="display:inline-flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:6px;background:#f1f5f9;border:1px solid #e2e8f0;color:#94a3b8;font-size:${Math.round(size * 0.5)}px;flex-shrink:0;vertical-align:middle;margin-right:8px;">📦</span>`; }
    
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
                    border-radius: 12px;
                padding: 8px 10px;
                    margin-bottom: 10px;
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
                .fr-topbar h2 { margin: 0; font-size: 15px !important; font-weight: 900; letter-spacing: 0.02em; color: #ffffff !important; }
                .fr-topbar p { display: none; } .fr-topbar .fr-btn-ghost, .fr-topbar .fr-live-pill { padding: 4px 7px !important; font-size: 12px !important; }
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
                .fr-utab-btn {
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
                .fr-utab-btn:hover { background: #e2e8f0; color: #0f172a; }
                .fr-utab-btn.active {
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
                .fr-handheld .fr-btn-primary, .fr-handheld .fr-btn-pack, .fr-handheld .fr-btn-ghost { padding: 14px 18px; font-size: 15px; } .fr-contrast { background: #000 !important; color: #fff !important; } .fr-contrast .fr-card, .fr-contrast .fr-order-box, .fr-contrast .fr-subtable th { background: #111 !important; color: #fff !important; border-color: #facc15 !important; } .fr-contrast input, .fr-contrast select { background: #222 !important; color: #fff !important; border-color: #facc15 !important; }
                .fr-lb-row { display:flex; justify-content:space-between; align-items:center; padding: 12px 16px; border-bottom: 1px solid #f1f5f9; }
                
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
                    .fr-kpi-grid { grid-template-columns: repeat(5, 1fr); gap: 10px; }
                }
                .fr-kpi-card {
                    border-radius: 16px;
                    padding: 16px;
                    color: #fff;
                    box-shadow: 0 8px 20px rgba(15, 23, 42, 0.1);
                }
                .fr-kpi-val { font-size: 28px; font-weight: 900; line-height: 1.1; }
                .fr-kpi-lbl { font-size: 11.5px; font-weight: 800; opacity: 0.92; margin-top: 4px; text-transform: uppercase; letter-spacing: .fr-kpi-card { padding: 10px 12px; } .fr-kpi-val { font-size: 18px; } .fr-kpi-lbl { font-size: 10px; } .fr-mobile-mode .fr-kpi-grid { grid-template-columns: repeat(2, 1fr); gap: 8px; } .fr-web-mode .fr-kpi-grid { grid-template-columns: repeat(5, 1fr); gap: 10px; } 0.03em; }
                .fr-date-pills { display: flex; gap: 6px; flex-wrap: wrap; }
      /* HOME LAUNCHER & MULTI-MODE UI */
      .fr-home-grid {
        display: grid;
        grid-template-columns: 1fr;
        gap: 16px;
        margin-top: 12px;
      }
      @media (min-width: 768px) {
        .fr-home-grid { grid-template-columns: repeat(3, 1fr); gap: 20px; }
      }
      .fr-mode-card {
        background: #ffffff;
        border: 1.5px solid #e2e8f0;
        border-radius: 18px;
        padding: 24px 20px;
        cursor: pointer;
        transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
        box-shadow: 0 4px 14px rgba(15, 23, 42, 0.05);
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        min-height: 170px;
      }
      .fr-mode-card:hover {
        transform: translateY(-3px);
        box-shadow: 0 12px 26px rgba(15, 23, 42, 0.1);
        border-color: #6366f1;
      }
      .fr-mode-card-title { font-size: 20px; font-weight: 800; color: #0f172a; margin-bottom: 6px; }
      .fr-mode-card-desc { font-size: 13px; color: #64748b; margin-bottom: 14px; }
      .fr-count-pills { display: flex; flex-wrap: wrap; gap: 8px; }
      .fr-count-pill {
        display: inline-flex; align-items: center; gap: 6px;
        padding: 5px 12px; border-radius: 999px;
        font-size: 12.5px; font-weight: 700;
        background: #eef2ff; color: #3730a3; border: 1px solid #c7d2fe;
      }
      .fr-mode-switcher {
        display: flex; flex-wrap: wrap; gap: 8px; width: 100%;
      }
      .fr-mode-pill {
        border: 1px solid rgba(255,255,255,0.22);
        background: rgba(255,255,255,0.1);
        color: #fff;
        padding: 7px 14px;
        border-radius: 999px;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
        transition: background 0.15s ease;
      }
      .fr-mode-pill:hover { background: rgba(255,255,255,0.2); }
      .fr-mode-pill.active { background: #fff; color: #1e293b; border-color: #fff; }
      .fr-stepper-btn {
        display: inline-flex; align-items: center; justify-content: center;
        width: 32px; height: 32px; border-radius: 8px;
        border: 1px solid #cbd5e1; background: #f8fafc; color: #0f172a;
        font-size: 16px; font-weight: 800; cursor: pointer;
      }
      .fr-stepper-btn:hover { background: #e2e8f0; }
      .fr-variance-pos { color: #059669; font-weight: 800; }
      .fr-variance-neg { color: #dc2626; font-weight: 800; }
      .fr-subtabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
      .fr-subtab-btn {
        padding: 9px 16px; border-radius: 10px; border: 1.5px solid #cbd5e1;
        background: #fff; color: #334155; font-size: 13.5px; font-weight: 700; cursor: pointer;
      }
      .fr-subtab-btn.active { background: #4f46e5; color: #fff; border-color: #4f46e5; }
            .fr-compact .fr-card { padding: 10px 12px; } .fr-sticky-scanbar { position: sticky; top: 8px; z-index: 20; } .fr-qty-chip { padding: 4px 10px; border-radius: 999px; border: 1px solid #cbd5e1; background: #fff; font-weight: 700; font-size: 12px; cursor: pointer; }  .fr-container { max-width: 100%; } .fr-wms-body { display: flex; flex-wrap: nowrap !important; align-items: flex-start; gap: 18px; } .fr-sidebar { width: 225px; flex: 0 0 225px; background: #1e293b; color: #e2e8f0; border-radius: 16px; padding: 14px 10px; display: flex; flex-direction: column; gap: 4px; position: sticky; top: 14px; box-shadow: 0 8px 24px rgba(15,23,42,0.18); } .fr-main-workspace { flex: 1 1 0%; min-width: 0; } .fr-nav-item { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 10px; border: none; background: transparent; color: #e2e8f0; font-weight: 600; font-size: 13.5px; cursor: pointer; text-align: left; width: 100%; transition: all .15s ease; } .fr-nav-item:hover { background: rgba(255,255,255,0.08); color: #ffffff; } .fr-nav-item.active { background: linear-gradient(90deg, #6366f1, #14b8a6); color: #ffffff; border-radius: 10px; font-weight: 700; } .fr-tree-group { display: flex; flex-direction: column; gap: 2px; margin-top: 2px; } .fr-tree-toggle { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 12px; border-radius: 10px; border: none; background: transparent; color: #cbd5e1; font-weight: 700; font-size: 13.5px; cursor: pointer; text-align: left; width: 100%; transition: all .15s ease; } .fr-tree-toggle:hover { background: rgba(255,255,255,0.08); color: #ffffff; } .fr-tree-toggle.active-group { color: #ffffff; background: rgba(99,102,241,0.16); } .fr-tree-children { display: flex; flex-direction: column; gap: 2px; padding-left: 14px; margin-left: 12px; border-left: 1px solid rgba(148,163,184,0.22); } .fr-tree-item { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 10px; border: none; background: transparent; color: #cbd5e1; font-weight: 500; font-size: 13px; cursor: pointer; text-align: left; width: 100%; transition: all .15s ease; } .fr-tree-item:hover { background: rgba(255,255,255,0.08); color: #ffffff; } .fr-tree-item.active { background: linear-gradient(90deg, #6366f1, #14b8a6); color: #ffffff; border-radius: 10px; font-weight: 700; } .fr-pick-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; flex-wrap: wrap; } .fr-utab-bar { display: flex; align-items: center; gap: 22px; border-bottom: 1px solid #e2e8f0; margin-bottom: 16px; } .fr-utab-btn { padding: 10px 4px; border: none; border-bottom: 3px solid transparent; background: transparent; color: #64748b; font-weight: 700; font-size: 14px; cursor: pointer; margin-bottom: -1px; transition: all .15s ease; } .fr-utab-btn:hover { color: #0f172a; } .fr-utab-btn.active { color: #0f172a; border-bottom: 3px solid #6366f1; } .fr-date-cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-bottom: 16px; } .fr-date-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; gap: 4px; } .fr-date-card-title { font-size: 12px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.04em; } .fr-date-card-val { font-size: 15px; font-weight: 800; color: #0f172a; } .fr-bottom-nav { display: none; } .fr-bottom-nav .fr-nav-item { flex-direction: column; gap: 2px; padding: 6px 10px; font-size: 11px; align-items: center; } .fr-split-pane { display: flex; gap: 16px; align-items: flex-start; } .fr-vtabs { width: 195px; flex-shrink: 0; display: flex; flex-direction: column; gap: 6px; background: #fff; padding: 10px; border-radius: 14px; border: 1px solid #e2e8f0; } .fr-utab-btn { text-align: left; padding: 10px 12px; border-radius: 10px; border: none; background: transparent; font-weight: 700; font-size: 13px; color: #475569; cursor: pointer; } .fr-utab-btn.active { background: transparent !important; color: #4f46e5 !important; border-bottom: 3px solid #6366f1 !important; border-radius: 0 !important; } .fr-split-content { flex: 1; min-width: 0; } @media (max-width: 859px) { .fr-wms-body { flex-direction: column; } .fr-split-pane { flex-direction: column; } .fr-vtabs { width: 100%; flex-direction: row; overflow-x: auto; } .fr-utab-btn { white-space: nowrap; } .fr-sidebar { display: none; } .fr-bottom-nav { display: flex; position: fixed; bottom: 0; left: 0; right: 0; z-index: 999; background: #ffffff; border-top: 1px solid #e2e8f0; justify-content: space-around; padding: 6px 4px; box-shadow: 0 -4px 16px rgba(15,23,42,0.08); } .fr-shell { padding-bottom: 78px !important; } } .fr-kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 12px; margin-bottom: 16px; } .fr-kpi-card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 14px 16px; box-shadow: 0 2px 8px rgba(15,23,42,0.04); } .fr-kpi-label { font-size: 12px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: .04em; } .fr-kpi-val { font-size: 22px; font-weight: 800; color: #0f172a; margin-top: 4px; } .fr-dark.fr-shell { background: #0f172a !important; color: #e2e8f0 !important; } .fr-dark .fr-topbar, .fr-dark .fr-card, .fr-dark .fr-sidebar, .fr-dark .fr-bottom-nav, .fr-dark .fr-kpi-card { background: #1e293b !important; border-color: #334155 !important; color: #e2e8f0 !important; } .fr-dark .fr-kpi-val { color: #f8fafc !important; } .fr-dark .fr-kpi-label { color: #94a3b8 !important; } .fr-dark .fr-nav-item { color: #cbd5e1; } .fr-dark .fr-nav-item:hover { background: #312e81; color: #e0e7ff; } .fr-dark .fr-nav-item.active { background: linear-gradient(135deg, #4f46e5 0%, #6d28d9 100%); color: #ffffff; } .fr-dark table { color: #e2e8f0 !important; border-color: #334155 !important; } .fr-dark th, .fr-dark td { border-color: #334155 !important; color: #e2e8f0 !important; } .fr-dark th { background: #0f172a !important; } .fr-dark input, .fr-dark select, .fr-dark textarea { background: #0f172a !important; color: #f8fafc !important; border-color: #475569 !important; } .fr-shell.fr-mobile-mode .fr-container { max-width: 560px; margin: 0 auto; padding: 10px 10px 84px 10px; } .fr-shell.fr-mobile-mode .fr-sidebar { display: flex !important; position: fixed; top: 0; left: 0; bottom: 0; width: 275px; max-width: 82vw; z-index: 1080; transform: translateX(-105%); transition: transform 0.24s ease; overflow-y: auto; border-radius: 0 18px 18px 0; padding-bottom: 90px !important; } .fr-shell.fr-mobile-mode .fr-sidebar.open { transform: translateX(0); } .fr-shell.fr-mobile-mode .fr-drawer-backdrop { display: none; position: fixed; inset: 0; background: rgba(15, 23, 42, 0.55); z-index: 1070; } .fr-shell.fr-mobile-mode .fr-drawer-backdrop.open { display: block; } .fr-shell.fr-mobile-mode .fr-bottom-nav { display: flex !important; position: fixed; bottom: 0; left: 50%; transform: translateX(-50%); max-width: 560px; width: 100%; z-index: 1060; background: #fff; border-top: 1px solid #e2e8f0; justify-content: space-around; padding: 6px 4px; } body:has(.fr-shell.fr-mobile-mode) .body-sidebar-container, body:has(.fr-shell.fr-mobile-mode) .mobile-bottom-nav { display: none !important; } .fr-table-wrap { width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch; } .fr-mobile-card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; margin-bottom: 10px; box-shadow: 0 2px 6px rgba(15, 23, 42, 0.04); } .fr-mobile-card.selected { border-color: #4f46e5; background: #eef2ff; } .fr-dark .fr-mobile-card { background: #1e293b; border-color: #334155; color: #f8fafc; } .fr-dark .fr-mobile-card.selected { border-color: #818cf8; background: #312e81; } .fr-mobile-card-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 6px; flex-wrap: wrap; } .fr-mobile-card-mid { font-size: 12.5px; color: #475569; display: flex; flex-wrap: wrap; gap: 6px 12px; margin-bottom: 10px; } .fr-dark .fr-mobile-card-mid { color: #cbd5e1; } .fr-mobile-card-bot { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; } .fr-dark .fr-bottom-nav { background: #1e293b !important; border-top-color: #334155 !important; color: #e2e8f0 !important; } .fr-card { overflow-x: auto; } .fr-shell.fr-web-mode .fr-container { max-width: 1280px; margin: 0 auto; padding: 14px 18px 28px 18px; } .fr-shell.fr-web-mode .fr-wms-body { display: flex; flex-wrap: nowrap !important; align-items: flex-start; gap: 18px; } .fr-shell.fr-web-mode .fr-sidebar { position: static !important; transform: none !important; width: 225px !important; flex: 0 0 225px !important; border-radius: 16px !important; padding: 14px 10px !important; z-index: 1 !important; display: flex !important; } .fr-shell.fr-web-mode #btn-hamburger, .fr-shell.fr-web-mode #btn-close-drawer, .fr-shell.fr-web-mode .fr-bottom-nav, .fr-shell.fr-web-mode .fr-drawer-backdrop { display: none !important; } </style>
        `);
    }

    setup_layout() {
        this.page.main.html(`
            <div class="fr-shell ${this.dark_mode ? 'fr-dark' : ''}">
                <div class="fr-container">
                    <!-- APP HEADER -->
                    <div class="fr-topbar"><button id="btn-hamburger" type="button" style="background:rgba(255,255,255,0.16);border:1px solid rgba(255,255,255,0.28);color:#fff;border-radius:10px;padding:6px 10px;font-size:18px;font-weight:800;cursor:pointer;margin-right:8px;"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round"><path d="M3 6h18M3 12h18M3 18h18"/></svg></button>
                        <div class="fr-brand">
                            <div class="fr-logo-badge"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"><path d="M3 5v14M7 5v14M10 5v14M14 5v14M17 5v14M21 5v14"/></svg></div>
                            <div>
                                <h2>FR BARCODE</h2>
                                <p>Pick • Pack • Dispatch & Real-Time Insights</p>
                            </div>
                        </div>
                        <button type="button" id="btn-dark-toggle" class="fr-btn-ghost" style="padding:4px 10px;border-radius:999px;font-size:13px;" title="Toggle Dark Mode">${this.dark_mode ? '☀️' : '🌙'}</button> <span id="fr-admin-settings-slot"></span> <button type="button" id="btn-sound-toggle" class="fr-btn-ghost" style="padding:4px 10px;border-radius:999px;font-size:13px;" title="Toggle Sound">${this.settings.enable_sound ? '🔊' : '🔇'}</button> <select id="top-wh-select" class="fr-btn-ghost" style="padding:4px 8px;border-radius:999px;font-size:12px;max-width:140px;"><option value="">All WH</option></select> <button id="btn-ui-mode" type="button" class="fr-btn-ghost" style="background:rgba(255,255,255,0.14);color:#fff;border-color:rgba(255,255,255,0.28);margin-right:6px;">💻 Web</button> <button type="button" id="btn-contrast-toggle" class="fr-btn-ghost" style="padding:4px 10px;border-radius:999px;font-size:13px;" title="High Contrast">🔆</button>
              
                    </div>
          <div class="fr-wms-body"><div id="fr-drawer-backdrop" class="fr-drawer-backdrop"></div><aside class="fr-sidebar" id="fr-sidebar"></aside><main class="fr-main-workspace"><div id="fr-dashboard-view"></div><div id="fr-scan-view" style="display:none;"></div><div id="fr-stock-view" style="display:none;"></div><div id="fr-more-view" style="display:none;"></div><div id="fr-moves-view" style="display:none;">
          <div id="fr-dispatch-view" style="display:none;">
                    <!-- 1. TOP HORIZONTAL PICK LIST MENU -->
                    <div id="fr-pick-workspace"><div class="fr-pick-header"><h2 style="margin:0;font-weight:800;">Pick</h2><div style="display:flex;align-items:center;gap:8px;"><input type="text" id="so-lookup-input" class="fr-input" placeholder="SAL-ORD-..." style="width:170px;padding:6px 10px;font-size:12.5px;" /><button type="button" id="so-lookup-btn" class="fr-btn fr-btn-ghost" style="padding:6px 12px;font-size:12.5px;">View SO</button><button type="button" id="btn-header-create-pl" class="fr-btn fr-btn-primary">+ Create Pick List</button></div></div>
                            <div class="fr-utab-bar">
                                <button type="button" class="fr-utab-btn active" data-pltab="create_picklist">Create</button>
                                <button type="button" class="fr-utab-btn" data-pltab="active_picklists">Active pick lists</button>
                                <button type="button" class="fr-utab-btn" data-pltab="completed_picklists">Completed</button>
                            </div><div class="fr-card"><div class="fr-card-body" id="picklist-workspace"></div></div></div>

                    <!-- 2. MIDDLE PACK STATION (SCAN / ENTER PICK LIST ID OR CLICK PACK NOW ABOVE) -->
                    <div class="fr-card" id="pack-section-anchor">
                        <div class="fr-pack-banner">
                            <h3>🏷️ Pack Station</h3>
                            <span style="font-size:12px; opacity:0.9;">Scan or enter Pick List ID • Direct Pack Ready</span>
                        </div>
                        <div class="fr-card-body" id="pack-workspace"></div>
                    </div>

                    <!-- 3. BOTTOM INSIGHTS DASHBOARD (DATE-FILTERED KPIs + RECENT DISPATCHES) -->
                    <div class="fr-card" id="fr-insights-section">
                        <div class="fr-card-body" id="insights-workspace"></div>
                    </div>
          </div>
          <div id="fr-receipt-view" style="display:none;"></div>
          <div id="fr-adjustment-view" style="display:none;"></div>
                    <div id="fr-returns-view" style="display:none;"></div><div id="fr-replenish-view" style="display:none;"></div></div></div></div></main></div><nav class="fr-bottom-nav"><button type="button" class="fr-nav-item active" data-nav="dashboard"><span>🏠</span><span>Dashboard</span></button><button type="button" class="fr-nav-item" data-nav="scan"><span>📷</span><span>Scan</span></button><button type="button" class="fr-nav-item" data-nav="moves"><span>🚚</span><span>Moves</span></button><button type="button" class="fr-nav-item" data-nav="stock"><span>📦</span><span>Stock</span></button><button type="button" class="fr-nav-item" data-nav="more"><span>⚙️</span><span>More</span></button></nav>
                </div>
            </div>
        `);

        this.page.main.find('.fr-utab-btn').on('click', (e) => {
            this.pl_tab = $(e.currentTarget).data('pltab');
            this.opened_pl = null;
            this.page.main.find('.fr-utab-btn').removeClass('active');
            $(e.currentTarget).addClass('active');
            this.render_picklist_section();
        });
    this.page.main.find('.fr-mode-pill').on('click', (e) => {
      const mode = $(e.currentTarget).data('mode');
      this.switch_mode(mode);
    });
                this.page.main.find('.fr-nav-item').on('click', (e) => { const tab = $(e.currentTarget).data('nav'); if (tab) this.switch_nav(tab); }); this.page.main.find('#btn-dark-toggle').on('click', (e) => { this.dark_mode = !this.dark_mode; localStorage.setItem('fr_dark_mode', this.dark_mode ? '1' : '0'); this.page.main.find('.fr-shell').toggleClass('fr-dark', this.dark_mode); $(e.currentTarget).text(this.dark_mode ? '☀️' : '🌙'); }); this.page.main.find('#btn-sound-toggle').on('click', (e) => {
                        this.settings.enable_sound = !this.settings.enable_sound;
                        $(e.currentTarget).text(this.settings.enable_sound ? '🔊' : '🔇');
                }); this.page.main.find('#btn-contrast-toggle').on('click', () => { this.settings.enable_high_contrast = !this.settings.enable_high_contrast; this.page.main.find('.fr-shell').toggleClass('fr-contrast', !!this.settings.enable_high_contrast); }); this.page.main.find('#top-wh-select').on('change', (e) => { this.active_warehouse = $(e.currentTarget).val() || ''; }); this.render_sidebar(); this.page.main.find('#btn-ui-mode').on('click', () => { this.ui_mode = this.ui_mode === 'mobile' ? 'web' : 'mobile'; localStorage.setItem('fr_ui_mode', this.ui_mode); this.apply_ui_mode(); });
    }
    apply_ui_mode() { const $shell = this.page.main.find('.fr-shell'); const is_mobile = this.ui_mode === 'mobile'; $shell.toggleClass('fr-mobile-mode', is_mobile).toggleClass('fr-web-mode', !is_mobile); this.page.main.find('#btn-ui-mode').text(is_mobile ? '💻 Web' : '📱 Mobile'); if (!is_mobile) { this.drawer_open = false; this.sync_drawer(); } }
    
    bind_events() { this.page.main.find('#btn-hamburger').on('click', () => { this.drawer_open = !this.drawer_open; this.sync_drawer(); }); this.page.main.find('#fr-drawer-backdrop').on('click', () => { this.drawer_open = false; this.sync_drawer();  }); this.page.main.find('#btn-header-create-pl').on('click', () => { if (!this.selected_orders || !this.selected_orders.size) { frappe.show_alert({ message: 'Select at least one order first', indicator: 'orange' }); return; } this.create_pick_list_action(Array.from(this.selected_orders)); }); this.page.main.on('click', '.so-detail-link', (e) => { e.stopPropagation(); e.preventDefault(); const so = $(e.currentTarget).attr('data-so'); if (so) this.show_sales_order_modal(so); }); this.page.main.on('click', '#so-lookup-btn', () => { const so = ($('#so-lookup-input').val() || '').trim(); if (!so) { frappe.show_alert({ message: 'Enter a Sales Order number', indicator: 'orange' }); return; } this.show_sales_order_modal(so); }); this.page.main.on('keypress', '#so-lookup-input', (e) => { if (e.which === 13) { e.preventDefault(); $('#so-lookup-btn').trigger('click'); } });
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
            if (!this.settings.enable_sound) return; const ctx = new (window.AudioContext || window.webkitAudioContext)();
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
                        this.page.main.find('.fr-utab-btn[data-pltab="active_picklists"]').click();
                    });
                    return;
                }

                const todayStr = frappe.datetime.get_today(); const tomorrowStr = frappe.datetime.add_days(todayStr, 1); let todayCnt = 0, tomorrowCnt = 0, otherCnt = 0; orders.forEach(o => { const d = (o.delivery_date || o.transaction_date || '').slice(0, 10); if (d === todayStr) todayCnt++; else if (d === tomorrowStr) tomorrowCnt++; else otherCnt++; }); let rows = orders.map(o => `
                    <div class="fr-mobile-card" data-so="${o.name}"><div class="fr-mobile-card-top"><div style="display:flex;align-items:center;gap:8px;"><input type="checkbox" class="fr-chk so-chk" value="${o.name}"><a href="#" class="so-detail-link" data-so="${o.name}" style="color:#2563eb;text-decoration:underline;font-weight:700;">${o.name}</a></div><span class="fr-badge fr-badge-green">Ready</span></div><div class="fr-mobile-card-mid"><span>👤 ${frappe.utils.escape_html(o.customer_name || '')}</span><span>📅 ${o.delivery_date || o.transaction_date || '-'}</span><span>📦 ${parseInt(o.total_qty || 0)} pcs</span></div><div class="fr-mobile-card-bot"><button type="button" class="fr-btn-ghost so-detail-link" data-so="${o.name}">👁️ View</button><button class="fr-btn-primary single-pick-btn" data-so="${o.name}">Create Pick →</button></div></div>
                   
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
                    <div class="fr-date-cards"><div class="fr-date-card"><div class="fr-date-card-title">Today</div><div class="fr-date-card-val">${todayCnt}</div></div><div class="fr-date-card"><div class="fr-date-card-title">Tomorrow</div><div class="fr-date-card-val">${tomorrowCnt}</div></div><div class="fr-date-card"><div class="fr-date-card-title">Other Dates</div><div class="fr-date-card-val">${otherCnt}</div></div></div><div class="fr-table-wrap">
                        
                            ${rows}
                    </div>
                `);

                const updateCount = () => ws.find('#sel-count').text(this.selected_orders.size);

                ws.find('.fr-mobile-card').on('click', (e) => {
                    if ($(e.target).is('button, input')) return;
                    const chk = $(e.currentTarget).find('.so-chk');
                    chk.prop('checked', !chk.prop('checked')).trigger('change');
                });

                ws.find('.so-chk').on('change', (e) => {
                    const so = $(e.currentTarget).val();
                    const tr = $(e.currentTarget).closest('.fr-mobile-card');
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
                this.page.main.find('.fr-utab-btn[data-pltab="active_picklists"]').click();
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
                    const is_opened = this.opened_pl && this.opened_pl.name === pl.name; const card_html = `
                        <div class="fr-mobile-card ${is_opened ? 'selected' : ''}"><div class="fr-mobile-card-top"><strong>${pl.name}</strong><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;"><span class="fr-badge fr-badge-blue">${pl.total_qty} pcs</span><span class="fr-badge ${pl.packed_count === pl.orders_count ? 'fr-badge-green' : 'fr-badge-amber'}">${pl.packed_count} / ${pl.orders_count} Packed</span></div></div><div class="fr-mobile-card-mid"><span>📋 <strong>${pl.orders_count} Order(s):</strong> ${pl.orders.map(o => `<a href="#" class="so-detail-link" data-so="${o.sales_order}" style="color:#2563eb;text-decoration:underline;">${o.sales_order}</a>${o.delivery_note ? ' (' + o.delivery_note + ')' : ''}`).join(', ')}</span><span>👤 ${pl.created_by} • 📅 ${is_active ? pl.creation : pl.completed_on}</span></div><div class="fr-mobile-card-bot"><button class="fr-btn-ghost view-pl-btn" data-pl="${pl.name}">${is_opened ? 'Hide Items' : 'View Items'}</button><button class="fr-btn-ghost print-pl-btn" data-pl="${pl.name}">🖨️ Print</button>${is_active ? `<button class="fr-btn-pack pack-direct-btn" data-pl="${pl.name}">📦 Pack Now ↓</button>` : ''}</div></div>
                    `;
                let inline_panel_html = ''; if (is_opened) {
                    let orders_cards = pl.orders.map(ord => {
                        let sku_rows = ord.items.map(it => `
                            <tr>
                                <td><span class="fr-badge" style="${this.get_zone_badge(it.zone)}">${it.zone}</span></td>
                                <td>${this.render_thumb(it.image)}<strong>${it.item_code}</strong></td>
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

                    inline_panel_html = `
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
return card_html + inline_panel_html; }).join('');
                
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
                        ${rows || `<div class="text-center text-muted py-4">No ${is_active ? 'active' : 'completed'} pick lists found.</div>`}
                    </div>

                     
                `);

                ws.find('#btn-refresh-pl').on('click', () => this.render_picklist_table(status, search));
                ws.find('#pl-search-input').on('keypress', (e) => {
                    if (e.which === 13) {
                        this.opened_pl = null;
                        this.render_picklist_table(status, $(e.currentTarget).val().trim());
                    }
                });

                ws.find('.view-pl-btn').on('click', (e) => {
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
                    this.moves_sub = 'pack'; this.render_moves_view(); this.load_pick_list_for_packing(pl, true);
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
            <div class="fr-scanner-bar fr-sticky-scanbar" id="scanner-box">
                <span style="font-size:18px;">🔫</span>
                <input type="text" id="scanner-input" class="fr-input"
                    placeholder="${this.pack_state ? 'Scan Item Barcode (or enter another PL-... ID)...' : 'Scan or enter Pick List ID (e.g. PL-00001)...'}" />
                <select id="pack-pl-select" class="fr-select" style="max-width:250px;"><option value="">-- Select Active Pick List --</option></select> <button class="fr-btn-primary" id="btn-submit-scan">Load</button> ${this.settings.enable_qty_multiplier ? '<button class="fr-qty-chip" data-mult="5">+5</button><button class="fr-qty-chip" data-mult="10">+10</button>' : ''} ${this.settings.enable_undo_scan && this.last_scan ? '<button class="fr-btn-ghost" id="btn-undo-scan">↩️ Undo Last Scan</button>' : ''}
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
                    <div style="font-weight:800; font-size:13px;">${o.sales_order} <a href="#" class="so-detail-link" data-so="${o.sales_order}" title="View Sales Order Details" style="color:#2563eb;text-decoration:underline;font-size:11px;font-weight:600;">Details</a></div>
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

                ${this.settings.enable_courier_awb ? `<label style="font-size:11.5px; font-weight:700;">Courier Name</label><input type="text" id="inp-courier-name" class="form-control" style="border-radius:10px; margin-bottom:8px;" placeholder="Courier Name..." value="${current_order.courier_name || ''}"><label style="font-size:11.5px; font-weight:700;">AWB / Tracking No</label><input type="text" id="inp-awb-no" class="form-control" style="border-radius:10px; margin-bottom:8px;" placeholder="AWB Number..." value="${current_order.awb_no || ''}">` : ''} <label style="font-size:11.5px; font-weight:700;">Print Format</label><select id="sel-print-size" class="form-control" style="border-radius:10px; font-weight:600; margin-bottom:10px;"><option value="A5/A6" ${(this.print_size || this.settings.default_print_size) === 'A5/A6' ? 'selected' : ''}>A5/A6 (Barcode Delivery Label)</option><option value="Thermal 4x6" ${(this.print_size || this.settings.default_print_size) === 'Thermal 4x6' ? 'selected' : ''}>Thermal 4x6 (Dispatch Label 4x6)</option></select> <div style="display:flex; flex-direction:column; gap:8px;"> ${this.settings.enable_whatsapp_share ? '<button class="fr-btn-ghost" id="btn-wa-share">📲 Share Tracking</button>' : ''}
                    <button class="fr-btn-amber" id="btn-save-handover" data-dn="${current_order.delivery_note}">
                        🏷️ Assign & Print A5/A6 Slip
                    </button>
                    <button class="fr-btn-primary" id="btn-print-invoice" data-dn="${current_order.delivery_note}">
                        🧾 Print Sales Invoice
                    </button> <button class="fr-btn-pack" id="btn-mark-delivered" style="margin-left:6px;">✅ Mark as Delivered</button> ${this.settings.enable_cod_tracking ? '<label style="margin-left:8px; font-weight:600; font-size:12px;"><input type="checkbox" id="chk-cod-collected"> COD Collected</label>' : ''}
                </div>
            </div>
        ` : `
            <div style="background:#fffbeb; border:1px solid #fde68a; border-radius:10px; padding:10px; font-size:12px; color:#92400e; font-weight:600; margin-top:10px;">
                🔒 Scan every item barcode to generate Tracking ID & unlock 4×6 label printing. ${this.settings.enable_box_weight ? `<div style="display:flex; gap:10px; margin-top:8px;"><div><label style="font-size:11px;">Boxes</label><input type="number" id="inp-box-count" class="form-control input-sm" value="1" min="1" style="width:70px;"></div><div><label style="font-size:11px;">Weight (kg)</label><input type="number" id="inp-box-weight" class="form-control input-sm" value="0" min="0" step="0.1" style="width:90px;"></div></div>` : ''} ${this.settings.enable_short_pick && total_scan > 0 && total_scan < total_req ? `<button class="btn btn-warning btn-sm" id="btn-short-pick" style="margin-top:8px;">⚠️ Short-Pick Partial</button>` : ''}
            </div>
        `;

        let sku_cards = current_order.items.map(it => {
            const done = it.scanned_qty >= it.required_qty;
            return `
                <div class="fr-sku-card ${done ? 'verified' : ''}">
                    <div>${this.render_thumb(it.image)}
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
                        <span class="fr-badge fr-badge-amber">PICK LIST: ${st.pick_list}</span><span style="font-size:12px; font-weight:700; color:#475569;">Packed ${st.orders.filter(o => o.packed).length} / ${st.orders.length} Orders</span>${st.orders.some(o => o.packed) ? '<button class="fr-btn-ghost" id="btn-print-all-labels" style="padding:4px 9px;">🖨️ Print All Labels</button>' : ''}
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

        ws.find('.fr-qty-chip').on('click', (e) => { const mult = parseInt($(e.currentTarget).data('mult'), 10); const inp = ws.find('#scanner-input').val().trim(); if (inp) { ws.find('#scanner-input').val(''); this.on_barcode(`${mult}*${inp.replace(/^\d+\*/, '')}`); } else if (current_order && !current_order.packed) { const nextItem = current_order.items.find(i => i.scanned_qty < i.required_qty); if (nextItem) this.verify_scanned_item(nextItem.item_code, mult); } }); ws.find('#btn-undo-scan').on('click', () => { if (!this.last_scan || !this.pack_state) return; const o = this.pack_state.orders[this.last_scan.order_idx]; if (o && !o.packed) { const ln = o.items.find(i => i.item_code === this.last_scan.item_code); if (ln) ln.scanned_qty = Math.max(0, ln.scanned_qty - this.last_scan.qty); } this.last_scan = null; this.render_pack_section(); }); ws.find('#btn-print-all-labels').on('click', () => { const fmt = (this.print_size || this.settings.default_print_size) === 'Thermal 4x6' ? 'Dispatch Label 4x6' : 'Barcode Delivery Label'; st.orders.filter(o => o.packed && o.delivery_note).forEach(o => { window.open(`/printview?doctype=Delivery%20Note&name=${encodeURIComponent(o.delivery_note)}&format=${encodeURIComponent(fmt)}&no_letterhead=0`, '_blank'); }); }); ws.find('#sel-print-size').on('change', (e) => { this.print_size = $(e.currentTarget).val(); }); ws.find('#btn-wa-share').on('click', () => { const msg = `Order ${current_order.sales_order} packed! Tracking ID: ${current_order.tracking_id || ''}${current_order.awb_no ? ' | AWB: ' + current_order.awb_no : ''}`; window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank'); }); ws.find('.fr-order-pill').on('click', (e) => {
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
                args: { delivery_note_name: dn, delivery_mode: mode, delivery_man: driver, courier_name: (ws.find('#inp-courier-name').val() || '').trim(), awb_no: (ws.find('#inp-awb-no').val() || '').trim() },
                callback: (r) => {
                    this.feedback(true); if (r.message && r.message.fulfillment_status === 'Delivered') { frappe.show_alert({ message: 'Marked as Delivered', indicator: 'green' }); }
                    window.open(`/printview?doctype=Delivery%20Note&name=${encodeURIComponent(dn)}&trigger_print=1&format=Barcode%20Delivery%20Label`, '_blank');
                    this.load_pick_list_for_packing(this.pack_state.pick_list, false);
                    this.render_picklist_section();
                    this.render_insights_section();
                }
            });
        });
        $('#sel-del-mode').on('change', function() { $('#btn-save-handover').text($(this).val() === 'Direct Customer Handover' ? 'Mark Delivered & Print Slip' : 'Assign & Print A5/A6 Slip'); }); ws.find('#btn-mark-delivered').on('click', () => { frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.mark_as_delivered', args: { delivery_note: current_order.delivery_note, sales_order: current_order.sales_order, cod_collected: $('#chk-cod-collected').is(':checked') ? 1 : 0 }, callback: () => { this.feedback(true); frappe.show_alert({ message: 'Marked as Delivered', indicator: 'green' }); this.load_pick_list_for_packing(this.pack_state.pick_list, false); this.render_picklist_section(); this.render_insights_section(); } }); }); ws.find('#btn-short-pick').on('click', () => { frappe.prompt({ fieldname: 'short_reason', label: 'Short-Pick Reason', fieldtype: 'Small Text', reqd: 1 }, (vals) => { frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.finalize_packed_order', args: { pick_list_name: this.pack_state.pick_list, sales_order: current_order.sales_order, scanned_items_json: JSON.stringify(current_order.items), allow_partial: 1, short_reason: vals.short_reason, box_count: parseInt($('#inp-box-count').val()) || 1, total_weight: parseFloat($('#inp-box-weight').val()) || 0 }, callback: (r) => { if (r.message) { this.feedback(true); frappe.show_alert({ message: 'Partial Order Packed!', indicator: 'green' }); this.load_pick_list_for_packing(this.pack_state.pick_list, false); this.render_picklist_section(); this.render_insights_section(); } } }); }, 'Short-Pick Partial', 'Confirm Short-Pick'); });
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

    bind_pack_bar_events(ws) { frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.get_pick_lists_by_status', args: { status: 'active' }, callback: (r) => { const lists = r.message || []; const $sel = ws.find('#pack-pl-select'); if ($sel.length) { $sel.html('<option value="">-- Select Active Pick List --</option>' + lists.map(pl => `<option value="${pl.name}">${pl.name} (${pl.packed_count || 0}/${pl.orders_count || 0} packed)</option>`).join('')); if (this.pack_state && this.pack_state.pick_list) $sel.val(this.pack_state.pick_list); } } }); ws.find('#pack-pl-select').on('change', (e) => { const val = $(e.currentTarget).val(); if (val) this.load_pick_list_for_packing(val, false); });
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

    on_barcode(code) { if (this.settings.enable_duplicate_scan_guard && code === this.last_scan_code && (Date.now() - this.last_scan_ts) < 1500) { frappe.show_alert({ message: 'Duplicate scan ignored (wait 1.5s)', indicator: 'orange' }); return; } this.last_scan_ts = Date.now(); this.last_scan_code = code; let qty = 1; let actualCode = code; if (this.settings.enable_qty_multiplier) { const m = String(code).match(/^(\d+)\*(.+)$/); if (m) { qty = parseInt(m[1], 10) || 1; actualCode = m[2].trim(); } }
        frappe.call({
            method: 'warehouse_barcode.warehouse_barcode.api.resolve_barcode',
            args: { barcode: actualCode },
            callback: (r) => {
                const res = r.message;
                if (res.type === 'Pick List') {
                    this.load_pick_list_for_packing(res.name, true);
                    return;
                }
                if (this.pack_state && res.item) {
                    this.verify_scanned_item(res.item.name, qty);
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
                this.pack_state = r.message; try { const raw = localStorage.getItem(`fr_pack_cache_${this.pack_state.pick_list}`); if (raw) { const cache = JSON.parse(raw); this.pack_state.orders.forEach(o => { if (!o.packed && cache[o.sales_order]) { o.items.forEach(i => { if (cache[o.sales_order][i.item_code]) i.scanned_qty = Math.min(i.required_qty, cache[o.sales_order][i.item_code]); }); } }); } } catch (e) {}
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

    verify_scanned_item(item_code, qty = 1) {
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

        const added = Math.min(qty, line.required_qty - line.scanned_qty); line.scanned_qty += added; this.last_scan = { order_idx: this.active_order_idx, item_code, qty: added }; try { const cache = {}; this.pack_state.orders.forEach(o => { cache[o.sales_order] = {}; o.items.forEach(i => { if (i.scanned_qty > 0) cache[o.sales_order][i.item_code] = i.scanned_qty; }); }); localStorage.setItem(`fr_pack_cache_${this.pack_state.pick_list}`, JSON.stringify(cache)); } catch (e) {}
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
                    scanned_items_json: JSON.stringify(order.items), box_count: parseInt($('#inp-box-count').val()) || 1, total_weight: parseFloat($('#inp-box-weight').val()) || 0
                },
                callback: (r) => {
                    this.is_finalizing = false; try { localStorage.removeItem(`fr_pack_cache_${this.pack_state.pick_list}`); } catch (e) {}
                    this.feedback(true);
                    frappe.show_alert({ message: `Packed! Tracking: ${r.message.tracking_id}`, indicator: 'green' });
                    if (this.settings.enable_auto_advance) { const next_unpacked = this.pack_state.orders.findIndex((o, idx) => idx !== this.active_order_idx && !o.packed); if (next_unpacked >= 0) { this.active_order_idx = next_unpacked; this.render_pack_section(); } } this.load_pick_list_for_packing(this.pack_state.pick_list, false);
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
            args: { date_range: this.insight_range, from_date: this.insight_from, to_date: this.insight_to },
            callback: (r) => {
                const d = r.message || { to_pick: 0, picking: 0, packed: 0, dispatched: 0, recent_dispatches: [] };

                let log_rows = d.recent_dispatches.map(row => `
                    <tr>
                        <td><strong style="color:#4f46e5;">${row.custom_tracking_id || '-'}</strong></td>
                        <td>
                            <a href="#" class="so-detail-link" data-so="${row.sales_order}" style="color:#2563eb;text-decoration:underline;font-weight:700;">${row.sales_order}</a><br>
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
                    ${(this.settings.enable_staff_leaderboard && d.staff_leaderboard && d.staff_leaderboard.length) ? `<div class="fr-card" style="margin-bottom:14px;"><h4>🏆 Staff Leaderboard</h4>${d.staff_leaderboard.map(s => `<div class="fr-lb-row" style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px solid #f1f5f9;"><span>${s.staff || s.name || s.user || '-'}</span><strong>${s.packed_count || s.count || 0}</strong></div>`).join('')}</div>` : ''} <div class="fr-header-row">
                        <div>
                            <h3 class="fr-title">📊 Fulfillment Insights</h3>
                            <p class="fr-subtitle">Live warehouse pipeline & daily dispatch performance</p>
                        </div>
                        <div class="fr-date-pills">
                            <button class="fr-btn-ghost ins-range-btn ${this.insight_range === 'today' ? 'active' : ''}" data-range="today">Today</button>
                            <button class="fr-btn-ghost ins-range-btn ${this.insight_range === 'yesterday' ? 'active' : ''}" data-range="yesterday">Yesterday</button>
                            <button class="fr-btn-ghost ins-range-btn ${this.insight_range === 'week' ? 'active' : ''}" data-range="week">Last 7 Days</button>
                            <button class="fr-btn-ghost ins-range-btn ${this.insight_range === 'all' ? 'active' : ''}" data-range="all">All Time</button><button class="fr-btn-ghost ins-range-btn ${this.insight_range === 'month' ? 'active' : ''}" data-range="month">Last 30 Days</button><button class="fr-btn-ghost ins-range-btn ${this.insight_range === 'custom' ? 'active' : ''}" data-range="custom">Custom</button>${this.insight_range === 'custom' ? `<input type="date" id="ins-from-date" class="form-control form-control-sm" value="${this.insight_from}" style="width:auto;display:inline-block;"><input type="date" id="ins-to-date" class="form-control form-control-sm" value="${this.insight_to}" style="width:auto;display:inline-block;"><button class="fr-btn-primary" id="btn-ins-apply">Apply</button>` : ''}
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
                    </div> ${this.settings.enable_sla_tracking ? `<div class="fr-kpi-card" style="background:linear-gradient(135deg,#0f766e,#14b8a6);"><div class="fr-kpi-val">${d.avg_pack_mins || 0}m</div><div class="fr-kpi-lbl">⏱️ Avg Pack: ${d.avg_pack_mins || 0}m</div></div><div class="fr-kpi-card" style="background:linear-gradient(135deg,#b91c1c,#ef4444);"><div class="fr-kpi-val">${d.sla_breaches || 0}</div><div class="fr-kpi-lbl">🚨 SLA Breaches: ${d.sla_breaches || 0}</div></div>` : ''}${this.settings.enable_low_stock_alerts ? `<div class="fr-kpi-card" style="background:linear-gradient(135deg,#b45309,#f59e0b);"><div class="fr-kpi-val">${d.low_stock_count || 0}</div><div class="fr-kpi-lbl">⚠️ Low Stock Items: ${d.low_stock_count || 0}</div></div>` : ''}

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

                ws.find('#btn-ins-apply').on('click', () => { this.insight_from = ws.find('#ins-from-date').val() || this.insight_from; this.insight_to = ws.find('#ins-to-date').val() || this.insight_to; this.render_insights_section(); }); ws.find('.ins-range-btn').on('click', (e) => {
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

  init() { navigator.wakeLock && navigator.wakeLock.request('screen').catch(()=>{}); this.apply_ui_mode();
        frappe.call({
            method: 'warehouse_barcode.warehouse_barcode.api.get_barcode_settings',
            callback: (r) => {
                if (r && r.message) {
                    this.settings = Object.assign({}, this.settings, r.message);
                    this.is_admin = r.message.is_admin !== undefined
                        ? !!r.message.is_admin
                        : (frappe.session.user === 'Administrator' || (frappe.user_roles || []).includes('System Manager'));
                    this.print_size = this.settings.default_print_size || 'A5/A6';
                    this.blind_count_toggled = !!this.settings.enable_blind_count_default;
                    $('.fr-shell').toggleClass('fr-compact', !!this.settings.enable_compact_mode); $('.fr-shell').toggleClass('fr-handheld', !!this.settings.enable_handheld_mode); $('.fr-shell').toggleClass('fr-contrast', !!this.settings.enable_high_contrast);
                    if (this.is_admin) {
                        $('#fr-admin-settings-slot').html('<button id="btn-admin-settings" class="fr-btn-ghost" style="background:rgba(255,255,255,0.14);color:#fff;border-color:rgba(255,255,255,0.28);margin-right:8px;">⚙️ Settings</button>');
                        $('#btn-admin-settings').on('click', () => this.open_settings_modal());
                    }
                }
                this.preload_warehouses();
                this.switch_mode('home');
            }, error: () => { this.preload_warehouses(); this.switch_mode('home'); }
        });
  }

    open_settings_modal() {
        const s = this.settings || {};
        const d = new frappe.ui.Dialog({
            title: 'Scanner Admin Settings',
            fields: [
                { fieldname: 'default_receiving_warehouse', label: 'Default Receiving Warehouse', fieldtype: 'Select', options: ['', ...(this.warehouses || []).map(w => w.name)], default: s.default_receiving_warehouse || '' }, { fieldname: 'lock_receiving_warehouse', label: 'Lock Receiving Warehouse for Non-Admins', fieldtype: 'Check', default: s.lock_receiving_warehouse !== undefined ? (s.lock_receiving_warehouse ? 1 : 0) : 1 }, { fieldname: 'enable_dispatch', label: 'Enable Dispatch Mode', fieldtype: 'Check', default: s.enable_dispatch ? 1 : 0 },
                { fieldname: 'enable_receipt', label: 'Enable Receipt Mode', fieldtype: 'Check', default: s.enable_receipt ? 1 : 0 },
                { fieldname: 'enable_adjustment', label: 'Enable Adjustment Mode', fieldtype: 'Check', default: s.enable_adjustment ? 1 : 0 },
                { fieldname: 'enable_returns', label: 'Enable Returns Mode', fieldtype: 'Check', default: s.enable_returns ? 1 : 0 },
                { fieldname: 'enable_qty_multiplier', label: 'Enable Qty Multiplier', fieldtype: 'Check', default: s.enable_qty_multiplier ? 1 : 0 },
                { fieldname: 'enable_auto_advance', label: 'Enable Auto Advance', fieldtype: 'Check', default: s.enable_auto_advance ? 1 : 0 },
                { fieldname: 'enable_undo_scan', label: 'Enable Undo Scan', fieldtype: 'Check', default: s.enable_undo_scan ? 1 : 0 },
                { fieldname: 'enable_blind_count_default', label: 'Enable Blind Count Default', fieldtype: 'Check', default: s.enable_blind_count_default ? 1 : 0 },
                { fieldname: 'enable_manager_only_adjustments', label: 'Enable Manager-Only Adjustments', fieldtype: 'Check', default: s.enable_manager_only_adjustments ? 1 : 0 },
                { fieldname: 'enable_courier_awb', label: 'Enable Courier AWB', fieldtype: 'Check', default: s.enable_courier_awb ? 1 : 0 },
                { fieldname: 'enable_whatsapp_share', label: 'Enable WhatsApp Share', fieldtype: 'Check', default: s.enable_whatsapp_share ? 1 : 0 },
                { fieldname: 'enable_staff_leaderboard', label: 'Enable Staff Leaderboard', fieldtype: 'Check', default: s.enable_staff_leaderboard ? 1 : 0 },
                { fieldname: 'enable_compact_mode', label: 'Enable Compact Mode', fieldtype: 'Check', default: s.enable_compact_mode ? 1 : 0 }, { fieldname: 'enable_sound', label: 'Enable Sound', fieldtype: 'Check', default: s.enable_sound ? 1 : 0 }, { fieldname: 'enable_handheld_mode', label: 'Enable Handheld Mode', fieldtype: 'Check', default: s.enable_handheld_mode ? 1 : 0 }, { fieldname: 'enable_short_pick', label: 'Enable Short Pick', fieldtype: 'Check', default: s.enable_short_pick ? 1 : 0 }, { fieldname: 'enable_batch_serial', label: 'Enable Batch/Serial', fieldtype: 'Check', default: s.enable_batch_serial ? 1 : 0 }, { fieldname: 'enable_box_weight', label: 'Enable Box Weight', fieldtype: 'Check', default: s.enable_box_weight ? 1 : 0 }, { fieldname: 'enable_manager_approval_queue', label: 'Enable Manager Approval Queue', fieldtype: 'Check', default: s.enable_manager_approval_queue ? 1 : 0 }, { fieldname: 'enable_credit_note_button', label: 'Enable Credit Note Button', fieldtype: 'Check', default: s.enable_credit_note_button ? 1 : 0 }, { fieldname: 'enable_sla_tracking', label: 'Enable SLA Tracking', fieldtype: 'Check', default: s.enable_sla_tracking ? 1 : 0 }, { fieldname: 'enable_low_stock_alerts', label: 'Enable Low Stock Alerts', fieldtype: 'Check', default: s.enable_low_stock_alerts ? 1 : 0 }, { fieldname: 'enable_cod_tracking', label: 'Enable COD Tracking', fieldtype: 'Check', default: s.enable_cod_tracking ? 1 : 0 }, { fieldname: 'assigned_warehouses', label: 'Assigned Warehouses', fieldtype: 'Data', default: s.assigned_warehouses || '' },
                { fieldname: 'default_print_size', label: 'Default Print Size', fieldtype: 'Select', options: 'A5/A6\nThermal 4x6', default: s.default_print_size || 'A5/A6' }, { fieldname: 'enable_high_contrast', label: 'Enable High Contrast', fieldtype: 'Check', default: s.enable_high_contrast ? 1 : 0 }, { fieldname: 'enable_duplicate_scan_guard', label: 'Enable Duplicate Scan Guard (1.5s)', fieldtype: 'Check', default: s.enable_duplicate_scan_guard !== false ? 1 : 0 }, { fieldname: 'enable_bin_scan_verify', label: 'Enable Bin Scan Verify', fieldtype: 'Check', default: s.enable_bin_scan_verify ? 1 : 0 }, { fieldname: 'over_receipt_tolerance_pct', label: 'Over Receipt Tolerance (%)', fieldtype: 'Float', default: s.over_receipt_tolerance_pct || 0 }, { fieldname: 'hide_costs_for_staff', label: 'Hide Costs for Staff', fieldtype: 'Check', default: s.hide_costs_for_staff ? 1 : 0 }
            ],
            primary_action_label: 'Save Settings',
            primary_action: (values) => {
                const payload = {
                    default_receiving_warehouse: values.default_receiving_warehouse || '', lock_receiving_warehouse: !!values.lock_receiving_warehouse, enable_dispatch: !!values.enable_dispatch,
                    enable_receipt: !!values.enable_receipt,
                    enable_adjustment: !!values.enable_adjustment,
                    enable_returns: !!values.enable_returns,
                    enable_qty_multiplier: !!values.enable_qty_multiplier,
                    enable_auto_advance: !!values.enable_auto_advance,
                    enable_undo_scan: !!values.enable_undo_scan,
                    enable_blind_count_default: !!values.enable_blind_count_default,
                    enable_manager_only_adjustments: !!values.enable_manager_only_adjustments,
                    enable_courier_awb: !!values.enable_courier_awb,
                    enable_whatsapp_share: !!values.enable_whatsapp_share,
                    enable_staff_leaderboard: !!values.enable_staff_leaderboard,
                    enable_compact_mode: !!values.enable_compact_mode, enable_sound: !!values.enable_sound, enable_handheld_mode: !!values.enable_handheld_mode, enable_short_pick: !!values.enable_short_pick, enable_batch_serial: !!values.enable_batch_serial, enable_box_weight: !!values.enable_box_weight, enable_manager_approval_queue: !!values.enable_manager_approval_queue, enable_credit_note_button: !!values.enable_credit_note_button, enable_sla_tracking: !!values.enable_sla_tracking, enable_low_stock_alerts: !!values.enable_low_stock_alerts, enable_cod_tracking: !!values.enable_cod_tracking, assigned_warehouses: (values.assigned_warehouses || '').trim(),
                    default_print_size: values.default_print_size || 'A5/A6', enable_high_contrast: !!values.enable_high_contrast, enable_duplicate_scan_guard: !!values.enable_duplicate_scan_guard, enable_bin_scan_verify: !!values.enable_bin_scan_verify, over_receipt_tolerance_pct: parseFloat(values.over_receipt_tolerance_pct) || 0, hide_costs_for_staff: !!values.hide_costs_for_staff
                };
                frappe.call({
                    method: 'warehouse_barcode.warehouse_barcode.api.save_barcode_settings',
                    args: { settings_json: JSON.stringify(payload) },
                    callback: (r) => {
                        if (r && r.message) {
                            this.settings = Object.assign({}, this.settings, r.message);
                            this.print_size = this.settings.default_print_size || 'A5/A6';
                            $('.fr-shell').toggleClass('fr-compact', !!this.settings.enable_compact_mode); $('.fr-shell').toggleClass('fr-handheld', !!this.settings.enable_handheld_mode); $('.fr-shell').toggleClass('fr-contrast', !!this.settings.enable_high_contrast);
                            frappe.show_alert({ message: 'Settings saved', indicator: 'green' });
                            d.hide();
                            if (this.app_mode === 'home') {
                                this.render_home_view();
                            }
                        }
                    }
                });
            }
        });
        d.show();
    }
  preload_warehouses(cb) {
    frappe.call({
      method: 'warehouse_barcode.warehouse_barcode.api.get_warehouses_and_zones',
      callback: (r) => {
        this.warehouses = r.message || []; this.page.main.find('#top-wh-select').html('<option value="">All WH</option>' + this.warehouse_options(this.active_warehouse));
        if (cb) cb(this.warehouses);
      }
    });
  }

  warehouse_options(selected = '') {
    return (this.warehouses || []).map(w =>
      `<option value="${frappe.utils.escape_html(w.name)}" ${w.name === selected ? 'selected' : ''}>${frappe.utils.escape_html(w.name)}${w.custom_zone ? ' (' + frappe.utils.escape_html(w.custom_zone) + ')' : ''}</option>`
    ).join('');
  }

  sync_drawer() { this.page.main.find('#fr-sidebar').toggleClass('open', !!this.drawer_open); this.page.main.find('#fr-drawer-backdrop').toggleClass('open', !!this.drawer_open); } render_sidebar() { const $sb = this.page.main.find('#fr-sidebar'); if (!$sb.length) return; if (!this.sidebar_expanded) this.sidebar_expanded = { moves: true, stock: false, more: false }; const groups = [ { key: 'moves', label: 'Moves', sub: this.moves_sub || 'pick', items: [ { id: 'pick', label: 'Pick' }, { id: 'pack', label: 'Pack' }, { id: 'receipt', label: 'Receiving' }, { id: 'bin_transfer', label: 'Bin Transfer' }, { id: 'replenish', label: 'Replenishment' }, { id: 'returns', label: 'Returns' }, { id: 'insights', label: 'Dispatch Insights' } ] }, { key: 'stock', label: 'Stock', sub: this.stock_sub || 'inventory', items: [ { id: 'inventory', label: 'Inventory Overview' }, { id: 'stock_count', label: 'Physical Count' }, { id: 'quick_adjust', label: 'Quick Adjust' }, { id: 'damage', label: 'Damage & Scrap' }, { id: 'aging', label: 'Aging & ABC' }, { id: 'approvals', label: 'Approval Center' } ] }, { key: 'more', label: 'More', sub: this.more_sub || 'labels', items: [ { id: 'labels', label: 'Label Hub' }, { id: 'movements', label: 'Stock Ledger' }, { id: 'alerts', label: 'Alerts' }, { id: 'offline_sync', label: 'Offline Sync' }, { id: 'settings', label: 'Admin Settings' } ] } ]; let html = `<div style="display:flex;align-items:center;justify-content:space-between;padding:10px 12px 12px;margin-bottom:8px;border-bottom:1px solid #e2e8f0;"><span style="font-weight:800;font-size:15px;letter-spacing:0.5px;">FR BARCODE</span><button id="btn-close-drawer" type="button" style="background:transparent;border:none;font-size:18px;font-weight:800;cursor:pointer;color:inherit;padding:2px 6px;">&#10005;</button></div><button type="button" class="fr-nav-item ${this.nav_tab === 'dashboard' ? 'active' : ''}" data-nav="dashboard">Dashboard</button><button type="button" class="fr-nav-item ${this.nav_tab === 'scan' ? 'active' : ''}" data-nav="scan">Scan</button>`; groups.forEach(g => { const exp = !!this.sidebar_expanded[g.key]; const isGrp = this.nav_tab === g.key; html += `<div class="fr-tree-group"><button type="button" class="fr-tree-toggle ${isGrp ? 'active-group' : ''}" data-group="${g.key}"><span>${g.label}</span><span>${exp ? '▾' : '▸'}</span></button>`; if (exp) { html += `<div class="fr-tree-children">` + g.items.map(it => `<button type="button" class="fr-tree-item ${isGrp && g.sub === it.id ? 'active' : ''}" data-group="${g.key}" data-sub="${it.id}">${it.label}</button>`).join('') + `</div>`; } html += `</div>`; }); $sb.html(html); $sb.find('#btn-close-drawer').on('click', () => { this.drawer_open = false; this.sync_drawer(); }); $sb.find('.fr-nav-item').on('click', (e) => { const nav = $(e.currentTarget).data('nav'); if (nav) { this.drawer_open = false; this.sync_drawer(); this.switch_nav(nav); } }); $sb.find('.fr-tree-toggle').on('click', (e) => { const grp = $(e.currentTarget).data('group'); this.sidebar_expanded[grp] = !this.sidebar_expanded[grp]; this.render_sidebar(); }); $sb.find('.fr-tree-item').on('click', (e) => { const grp = $(e.currentTarget).data('group'); const sub = $(e.currentTarget).data('sub'); if (grp === 'moves') this.moves_sub = sub; else if (grp === 'stock') this.stock_sub = sub; else if (grp === 'more') this.more_sub = sub; this.drawer_open = false; this.sync_drawer(); this.switch_nav(grp); }); } switch_nav(tab) { if (!this.sidebar_expanded) this.sidebar_expanded = { moves: true, stock: false, more: false }; if (['moves', 'stock', 'more'].includes(tab)) this.sidebar_expanded[tab] = true; this.nav_tab = tab; this.page.main.find('.fr-nav-item').removeClass('active'); this.page.main.find('.fr-nav-item[data-nav="' + tab + '"]').addClass('active'); ['dashboard', 'scan', 'moves', 'stock', 'more'].forEach(t => this.page.main.find('#fr-' + t + '-view').toggle(t === tab)); if (tab === 'dashboard') this.render_dashboard_view(); else if (tab === 'scan') this.render_scan_view(); else if (tab === 'moves') this.render_moves_view(); else if (tab === 'stock') this.render_stock_view(); else if (tab === 'more') this.render_more_view(); this.render_sidebar(); } render_dashboard_view() { const $el = this.page.main.find('#fr-dashboard-view'); $el.html('<div class="fr-card"><div class="fr-card-body">Loading dashboard...</div></div>'); frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.get_dashboard_overview', callback: (r) => { const d = r.message || {}; const kpis = [ ['Total SKUs', d.total_skus || 0], ['Stock Qty', d.total_stock_qty || 0], ['Inventory Value ₹', '₹' + Number(d.total_inventory_value || 0).toLocaleString('en-IN')], ["Today's Dispatch", d.todays_dispatch || 0], ["Today's Receiving", d.todays_receiving || 0], ['Pending Orders', d.pending_orders || 0], ['Active Pick Lists', d.active_picklists || 0], ['Low Stock Items', d.low_stock_count || 0], ['Warehouses', d.total_warehouses || 0], ['Pending Approvals', d.pending_approvals_count || 0] ]; const kpiHtml = kpis.filter(k => !((this.settings.hide_costs_for_staff && !this.is_admin) && String(k[0]).includes('Value ₹'))).map(k => '<div class="fr-kpi-card"><div class="fr-kpi-label">' + k[0] + '</div><div class="fr-kpi-val">' + k[1] + '</div></div>').join(''); const alerts = []; if (d.low_stock_count) alerts.push('⚠️ ' + d.low_stock_count + ' Low Stock Items need attention'); if (d.pending_approvals_count) alerts.push('🕒 ' + d.pending_approvals_count + ' Pending Approvals'); if (d.pending_orders) alerts.push('📋 ' + d.pending_orders + ' Pending Orders'); const alertHtml = alerts.length ? alerts.map(a => '<div style="padding:8px 0;border-bottom:1px solid #e2e8f0;">' + a + '</div>').join('') : '<div style="color:#16a34a;">✅ All warehouse systems normal</div>'; $el.html('<div class="fr-kpi-grid">' + kpiHtml + '</div><div class="fr-card" style="margin-bottom:16px;"><div class="fr-card-body"><h4 style="margin:0 0 10px 0;">Quick Actions</h4><div style="display:flex;flex-wrap:wrap;gap:8px;"><button type="button" class="fr-btn-primary fr-qj" data-nav="scan">📷 Scan Lookup</button><button type="button" class="fr-btn-primary fr-qj" data-mode="dispatch">🚚 Dispatch</button><button type="button" class="fr-btn-primary fr-qj" data-mode="receipt">📥 Receiving</button><button type="button" class="fr-btn-primary fr-qj" data-mode="adjustment">⚖️ Adjustment</button><button type="button" class="fr-btn-primary fr-qj" data-mode="returns">↩️ Returns</button><button type="button" class="fr-btn-ghost fr-qj" data-nav="stock">📦 Stock</button></div></div></div><div class="fr-card"><div class="fr-card-body"><h4 style="margin:0 0 10px 0;">🔔 Alert Center</h4>' + alertHtml + '</div></div><div class="fr-card" style="margin-top:16px;"><div class="fr-card-body"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;"><h4 style="margin:0;">📋 Sales Orders Fulfillment Tracker</h4><input type="text" id="dash-order-search" class="fr-input" placeholder="Search SO # or Customer..." style="max-width:260px;"></div><div id="dash-order-chips" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;"></div><div id="dash-orders-body">Loading sales orders...</div><div id="dash-orders-pagination"></div></div></div>'); $el.find('.fr-qj').on('click', (e) => { const nav = $(e.currentTarget).data('nav'); const mode = $(e.currentTarget).data('mode'); if (nav) this.switch_nav(nav); else if (mode) { this.moves_sub = mode === 'dispatch' ? 'pick' : mode; this.switch_nav('moves'); } }); if (!this.dash_order_filter) this.dash_order_filter = 'All'; if (this.dash_order_search === undefined) this.dash_order_search = ''; if (!this.dash_order_page) this.dash_order_page = 1; if (!this.dash_order_page_size) this.dash_order_page_size = 10; const statuses = ['All', 'Pending', 'To Be Picked', 'To Be Packed', 'To Be Dispatched', 'To Be Delivered', 'Delivered']; const badgeMap = { 'Delivered': 'fr-badge-green', 'To Be Delivered': 'fr-badge-blue', 'To Be Dispatched': 'fr-badge-blue', 'To Be Packed': 'fr-badge-amber', 'To Be Picked': 'fr-badge-amber', 'Pending': 'fr-badge-red' }; $el.find('#dash-order-search').val(this.dash_order_search); $el.find('#dash-order-chips').html(statuses.map(st => `<button type="button" class="${this.dash_order_filter === st ? 'fr-btn-primary' : 'fr-btn-ghost'} dash-order-chip" data-status="${st}">${st}</button>`).join('')); const load_orders = () => { $el.find('#dash-orders-body').html('<div style="color:#64748b;font-size:13px;">Loading sales orders...</div>'); frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.get_dashboard_orders', args: { status_filter: this.dash_order_filter, search: this.dash_order_search, page: this.dash_order_page, page_size: this.dash_order_page_size }, callback: (res) => { const data = res.message || {}; const orders = Array.isArray(data) ? data : (data.orders || []); const total = Array.isArray(data) ? orders.length : (data.total || 0); if (!orders.length) { $el.find('#dash-orders-body').html('<div style="color:#94a3b8;font-size:13px;">No matching sales orders found.</div>'); $el.find('#dash-orders-pagination').html(''); return; } $el.find('#dash-orders-body').html('<div class="fr-table-wrap">' + orders.map(o => { const so = o.name || o.sales_order || ''; const st = o.fulfillment_status || o.status || 'Pending'; const bcls = badgeMap[st] || 'fr-badge-gray'; return `<div class="fr-mobile-card"><div class="fr-mobile-card-top"><a href="#" class="so-detail-link" data-so="${frappe.utils.escape_html(so)}" style="color:#2563eb;text-decoration:underline;font-weight:700;">${frappe.utils.escape_html(so)}</a><span class="fr-badge ${bcls}">${frappe.utils.escape_html(st)}</span></div><div class="fr-mobile-card-mid"><span>👤 ${frappe.utils.escape_html(o.customer_name || o.customer || '')}</span><span>📅 ${frappe.utils.escape_html(o.delivery_date || o.transaction_date || '-')}</span><span>📦 ${parseInt(o.total_qty || o.qty || 0)} pcs</span></div><div class="fr-mobile-card-bot"><button type="button" class="fr-btn-ghost so-detail-link" data-so="${frappe.utils.escape_html(so)}">👁️ View Details</button></div></div>`; }).join('') + '</div>'); const total_pages = Math.max(1, Math.ceil(total / this.dash_order_page_size)); $el.find('#dash-orders-pagination').html(`<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-top:12px;"><select id="dash-page-size" class="fr-input" style="width:auto;padding:4px 8px;font-size:12px;"><option value="10" ${this.dash_order_page_size === 10 ? 'selected' : ''}>Show 10</option><option value="20" ${this.dash_order_page_size === 20 ? 'selected' : ''}>Show 20</option><option value="50" ${this.dash_order_page_size === 50 ? 'selected' : ''}>Show 50</option></select><div style="display:flex;align-items:center;gap:8px;"><button type="button" class="fr-btn-ghost" id="dash-prev-page" ${this.dash_order_page <= 1 ? 'disabled' : ''}>← Prev</button><span style="font-size:12px;color:#64748b;">Page ${this.dash_order_page} of ${total_pages}</span><button type="button" class="fr-btn-ghost" id="dash-next-page" ${this.dash_order_page >= total_pages ? 'disabled' : ''}>Next →</button></div></div>`); $el.find('#dash-page-size').on('change', (e) => { this.dash_order_page_size = parseInt($(e.currentTarget).val(), 10) || 10; this.dash_order_page = 1; load_orders(); }); $el.find('#dash-prev-page').on('click', () => { if (this.dash_order_page > 1) { this.dash_order_page--; load_orders(); } }); $el.find('#dash-next-page').on('click', () => { if (this.dash_order_page < total_pages) { this.dash_order_page++; load_orders(); } }); } }); }; $el.find('.dash-order-chip').on('click', (e) => { this.dash_order_filter = $(e.currentTarget).data('status'); this.dash_order_page = 1; $el.find('.dash-order-chip').removeClass('fr-btn-primary').addClass('fr-btn-ghost'); $(e.currentTarget).removeClass('fr-btn-ghost').addClass('fr-btn-primary'); load_orders(); }); $el.find('#dash-order-search').on('input', (e) => { clearTimeout(this._dash_search_t); this.dash_order_search = $(e.currentTarget).val(); this.dash_order_page = 1; this._dash_search_t = setTimeout(() => load_orders(), 300); }); load_orders(); } }); } render_scan_view() { const $el = this.page.main.find('#fr-scan-view'); const p = this.lookup_product; let prodHtml = '<div style="color:#64748b;padding:12px 0;">Scan or enter a barcode / Item Code to inspect stock & barcodes.</div>'; if (p && p.item) { const it = p.item; const img = it.image ? '<img src="' + frappe.utils.escape_html(it.image) + '" style="width:72px;height:72px;object-fit:cover;border-radius:10px;border:1px solid #e2e8f0;" />' : '<div style="width:72px;height:72px;border-radius:10px;background:#f1f5f9;display:flex;align-items:center;justify-content:center;font-size:24px;">📦</div>'; const bcs = (p.barcodes || []).map(b => '<span style="display:inline-block;padding:3px 8px;border-radius:999px;background:#ede9fe;color:#4f46e5;font-size:12px;font-weight:700;margin:2px 4px 2px 0;">' + frappe.utils.escape_html(b.barcode) + '</span>').join('') || '<span style="color:#94a3b8;">None</span>'; const rows = (p.bins || []).map(b => { const avail = flt(b.actual_qty) - flt(b.reserved_qty); return '<tr><td>' + frappe.utils.escape_html(b.warehouse) + '</td><td>' + flt(b.actual_qty) + '</td><td>' + flt(b.reserved_qty) + '</td><td><strong>' + avail + '</strong></td></tr>'; }).join('') || '<tr><td colspan="4" style="text-align:center;color:#94a3b8;">No stock in warehouses</td></tr>'; prodHtml = '<div style="display:flex;gap:14px;align-items:center;margin-bottom:14px;">' + img + '<div><div style="font-size:18px;font-weight:800;">' + frappe.utils.escape_html(it.item_name || it.item_code) + '</div><div style="font-size:13px;color:#64748b;">Item Code: <strong>' + frappe.utils.escape_html(it.item_code) + '</strong></div><div style="margin-top:6px;">Barcodes: ' + bcs + '</div></div></div><div style="display:flex;gap:8px;margin-bottom:14px;"><button type="button" class="fr-btn-primary" id="btn-lookup-transfer">🚚 Transfer</button><button type="button" class="fr-btn-ghost" id="btn-lookup-count">⚖️ Count</button></div><table class="table table-bordered" style="width:100%;margin:0;"><thead><tr><th>Warehouse</th><th>Actual</th><th>Reserved</th><th>Available</th></tr></thead><tbody>' + rows + '</tbody></table>'; } const histHtml = (this.scan_history || []).slice(0, 10).map(h => '<div class="fr-hist-row" data-code="' + frappe.utils.escape_html(h.code) + '" style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid #e2e8f0;cursor:pointer;"><span><strong>' + frappe.utils.escape_html(h.code) + '</strong> — ' + frappe.utils.escape_html(h.name || '') + '</span><span style="font-size:12px;color:#64748b;">' + frappe.utils.escape_html(h.time || '') + '</span></div>').join('') || '<div style="color:#94a3b8;">No recent scans yet.</div>'; $el.html('<div class="fr-card" style="margin-bottom:16px;"><div class="fr-card-body"><h3 style="margin:0 0 12px 0;">📷 Barcode Scan & Product Lookup</h3><div style="display:flex;gap:8px;"><input type="text" id="global-scan-input" class="form-control" placeholder="Scan or type barcode / item code..." style="flex:1;" /><button type="button" id="btn-global-cam" class="fr-btn-ghost">📷 Camera</button><button type="button" id="btn-global-go" class="fr-btn-primary">Lookup</button></div></div></div><div class="fr-card" style="margin-bottom:16px;"><div class="fr-card-body"><h4 style="margin:0 0 10px 0;">Product Lookup Card</h4>' + prodHtml + '</div></div>' + (this.unknown_barcode ? '<div class="fr-card" style="margin-bottom:16px;border:1px solid #f59e0b;"><div class="fr-card-body"><h4 style="margin:0 0 10px 0;">🔗 Link Unknown Barcode to Item</h4><div style="margin-bottom:8px;font-size:13px;color:#64748b;">Barcode: <strong>' + frappe.utils.escape_html(this.unknown_barcode) + '</strong></div><div style="display:flex;gap:8px;"><input type="text" id="link-item-code" class="form-control" placeholder="Enter Item Code..." style="flex:1;" /><button type="button" id="btn-link-barcode" class="fr-btn-primary">Link Barcode</button></div></div></div>' : '') + '<div class="fr-card"><div class="fr-card-body"><h4 style="margin:0 0 10px 0;">Recent Scan History</h4>' + histHtml + '</div></div>'); const runLookup = (code) => { if (!code) return; frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.resolve_barcode', args: { barcode: code }, callback: (r1) => { const itemCode = (r1.message && r1.message.item_code) || code; frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.get_product_lookup', args: { code: itemCode }, callback: (r2) => { if (r2.message && r2.message.item) { this.unknown_barcode = null; this.lookup_product = r2.message; this.scan_history = [{ code: itemCode, name: r2.message.item.item_name || '', time: new Date().toLocaleTimeString() }].concat((this.scan_history || []).filter(x => x.code !== itemCode)).slice(0, 20); localStorage.setItem('fr_scan_history', JSON.stringify(this.scan_history)); this.render_scan_view(); } else { this.unknown_barcode = code; this.lookup_product = null; frappe.show_alert({ message: 'Item not found: ' + code, indicator: 'orange' }); this.render_scan_view(); } } }); }, error: () => { this.unknown_barcode = code; this.lookup_product = null; this.render_scan_view(); } }); }; $el.find('#btn-global-go').on('click', () => runLookup($el.find('#global-scan-input').val().trim())); $el.find('#global-scan-input').on('keydown', (e) => { if (e.key === 'Enter') runLookup($(e.currentTarget).val().trim()); }).focus(); $el.find('#btn-global-cam').on('click', () => { if (frappe.ui && frappe.ui.Scanner) { new frappe.ui.Scanner({ dialog: true, multiple: false, on_scan: (data) => runLookup(data.decodedText) }); } else { frappe.show_alert({ message: 'Camera scanner not supported on this device', indicator: 'orange' }); } }); $el.find('.fr-hist-row').on('click', (e) => runLookup($(e.currentTarget).data('code'))); $el.find('#btn-lookup-transfer').on('click', () => this.switch_mode('dispatch')); $el.find('#btn-lookup-count').on('click', () => this.switch_mode('adjustment')); $el.find('#btn-link-barcode').on('click', () => { const ic = $el.find('#link-item-code').val().trim(); if (!ic) { frappe.show_alert({ message: 'Enter Item Code', indicator: 'orange' }); return; } frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.link_barcode_to_item', args: { item_code: ic, barcode: this.unknown_barcode }, callback: (r) => { if (!r.exc) { frappe.show_alert({ message: 'Barcode linked to ' + ic, indicator: 'green' }); const c = this.unknown_barcode; this.unknown_barcode = null; runLookup(c); } } }); }); } render_moves_view() { const $moves = this.page.main.find('#fr-moves-view').show(); const s = this.settings || {}; const tabs = []; if (s.enable_dispatch !== false) { tabs.push({ id: 'pick', label: '📋 Pick' }); tabs.push({ id: 'pack', label: '🏷️ Pack' }); } if (s.enable_receipt !== false) tabs.push({ id: 'receipt', label: '📥 Receiving' }); if (s.enable_adjustment !== false) { tabs.push({ id: 'bin_transfer', label: '🔄 Bin Transfer' }); tabs.push({ id: 'replenish', label: '🔁 Replenishment' }); } if (s.enable_returns !== false) tabs.push({ id: 'returns', label: '↩️ Returns' }); if (s.enable_dispatch !== false) tabs.push({ id: 'insights', label: '📈 Dispatch Insights' }); if (!tabs.length) tabs.push({ id: 'pick', label: '📋 Pick' }); if (this.moves_sub === 'dispatch') this.moves_sub = 'pick'; if (!this.moves_sub || !tabs.some(t => t.id === this.moves_sub)) this.moves_sub = tabs[0].id;  this.switch_mode(this.moves_sub); } render_replenish_view() { const $el = this.page.main.find('#fr-replenish-view'); $el.html('<div class="fr-card"><div class="fr-card-body"><h3 style="margin:0 0 12px 0;">🔁 Replenishment Suggestions</h3><div id="fr-replenish-body" class="text-muted">Loading low stock suggestions...</div></div></div>'); frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.get_replenishment_suggestions', callback: (r) => { const items = (r && r.message) || []; const $body = $el.find('#fr-replenish-body'); if (!items.length) { $body.html('<div class="text-muted">No low stock items needing replenishment.</div>'); return; } const rows = items.map((it, idx) => { const needed = Math.max(1, Math.ceil((it.reorder_level || 1) - (it.actual_qty || 0))); const qty = it.source_qty ? Math.min(needed, it.source_qty) : needed; return `<tr><td><strong>${frappe.utils.escape_html(it.item_code)}</strong><br><small class="text-muted">${frappe.utils.escape_html(it.item_name || '')}</small></td><td>${frappe.utils.escape_html(it.source_warehouse || '—')} <small class="text-muted">(${flt(it.source_qty || 0)})</small></td><td>${frappe.utils.escape_html(it.warehouse || '')} <small class="text-muted">(${flt(it.actual_qty || 0)} / ${flt(it.reorder_level || 0)})</small></td><td><input type="number" class="form-control input-sm rep-qty" data-idx="${idx}" value="${qty}" min="1" style="width:80px;"></td><td><button type="button" class="btn btn-sm btn-primary btn-rep-now" data-idx="${idx}" ${!it.source_warehouse ? 'disabled' : ''}>Replenish Now</button></td></tr>`; }).join(''); $body.html(`<div style="overflow-x:auto;"><table class="table table-bordered table-condensed"><thead><tr><th>Item</th><th>Source Warehouse</th><th>Target Warehouse</th><th>Qty</th><th>Action</th></tr></thead><tbody>${rows}</tbody></table></div>`); $body.find('.btn-rep-now').on('click', (e) => { const idx = $(e.currentTarget).data('idx'); const it = items[idx]; const qty = Math.max(1, parseFloat($body.find(`.rep-qty[data-idx="${idx}"]`).val()) || 1); frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.create_bin_transfer', args: { source_warehouse: it.source_warehouse, target_warehouse: it.warehouse, items_json: JSON.stringify([{ item_code: it.item_code, qty: qty }]) }, freeze: true, callback: (res) => { if (res && res.message) { frappe.show_alert({ message: `Replenished ${it.item_code} (${res.message.stock_entry || 'Done'})`, indicator: 'green' }); this.render_replenish_view(); } } }); }); } }); } download_csv(filename, headers, rows) { const esc = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; const csv = [headers.map(esc).join(',')].concat(rows.map(r => r.map(esc).join(','))).join(String.fromCharCode(10)); const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url); } render_stock_view() { const $el = this.page.main.find('#fr-stock-view'); const tabs = [{ id: 'inventory', label: '📊 Inventory Overview' }, { id: 'stock_count', label: '📋 Physical Count' }, { id: 'quick_adjust', label: '➕➖ Quick Adjust' }, { id: 'damage', label: '⚠️ Damage & Scrap' }, { id: 'aging', label: '📈 Aging & ABC' }, { id: 'approvals', label: '✅ Approval Center' }]; if (!this.stock_sub) this.stock_sub = 'inventory'; $el.html('<div id="fr-stock-body" class="fr-card"><div class="fr-card-body"></div></div>'); const $body = $el.find('#fr-stock-body .fr-card-body'); if (this.stock_sub === 'stock_count') { this.render_stock_count($body); return; } if (this.stock_sub === 'damage') { this.render_damage_scrap($body); return; } if (this.stock_sub === 'approvals') { this.render_pending_approvals($body); return; } if (this.stock_sub === 'quick_adjust') { $body.html('<h4 style="margin:0 0 12px 0;">➕➖ Quick Adjust</h4><div style="display:grid;gap:10px;max-width:480px;"><input type="text" id="qa-item" class="form-control" placeholder="Item Code or Barcode" /><select id="qa-wh" class="form-control">' + this.warehouse_options(this.default_warehouse || '') + '</select><input type="number" id="qa-qty" class="form-control" placeholder="Quantity Change (+ / -)" step="any" /><input type="text" id="qa-reason" class="form-control" placeholder="Reason" /><button type="button" id="qa-submit" class="fr-btn-primary">Submit Adjustment</button></div>'); $body.find('#qa-submit').on('click', () => { const item_code = $body.find('#qa-item').val().trim(); const warehouse = $body.find('#qa-wh').val(); const qty = parseFloat($body.find('#qa-qty').val()); const reason = $body.find('#qa-reason').val().trim(); if (!item_code || !warehouse || !qty) { frappe.show_alert({ message: 'Enter item, warehouse, and non-zero qty', indicator: 'orange' }); return; } frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.create_stock_adjustment', args: { item_code, warehouse, qty, reason }, freeze: true, callback: (r) => { if (!r.exc) { frappe.show_alert({ message: 'Stock adjustment created', indicator: 'green' }); $body.find('#qa-item,#qa-qty,#qa-reason').val(''); } } }); }); return; } if (this.stock_sub === 'aging') { $body.html('<div class="text-muted">Loading Stock Aging & ABC Analysis...</div>'); frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.get_stock_aging_summary', args: { warehouse: this.default_warehouse || '' }, callback: (r) => { const rows = (r && r.message && (r.message.items || r.message)) || []; if (!Array.isArray(rows) || !rows.length) { $body.html('<div class="text-muted">No aging data found.</div>'); return; } const trs = rows.map(it => '<tr><td><strong>' + frappe.utils.escape_html(it.item_code || '') + '</strong><br><small class="text-muted">' + frappe.utils.escape_html(it.item_name || '') + '</small></td><td>' + flt(it.qty || it.actual_qty || 0) + '</td><td>' + (it.age_days != null ? it.age_days + 'd' : frappe.utils.escape_html(it.aging_bucket || '-')) + '</td><td>' + frappe.utils.escape_html(it.abc_class || it.abc || '-') + '</td></tr>').join(''); $body.html('<h4 style="margin:0 0 12px 0;">📈 Aging & ABC</h4><div style="overflow-x:auto;"><table class="table table-bordered table-condensed"><thead><tr><th>Item</th><th>Qty</th><th>Age</th><th>ABC</th></tr></thead><tbody>' + trs + '</tbody></table></div>'); } }); return; } const whVal = this.stock_wh || ''; const srchVal = this.stock_search || ''; $body.html(`<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:14px;"><select id="inv-wh" class="form-control" style="max-width:220px;"><option value="">All Warehouses</option>${this.warehouse_options(whVal)}</select><input type="text" id="inv-search" class="form-control" style="max-width:260px;" placeholder="Search Item Code / Name..." value="${frappe.utils.escape_html(srchVal)}" /><button type="button" id="inv-filter-btn" class="fr-btn-primary">Filter</button><button type="button" id="inv-csv-btn" class="fr-btn-ghost">Export CSV</button></div><div id="inv-table-wrap" class="text-muted">Loading inventory...</div>`); let lastRows = []; const loadInv = () => { this.stock_wh = $body.find('#inv-wh').val() || ''; this.stock_search = ($body.find('#inv-search').val() || '').trim(); frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.get_inventory_overview', args: { warehouse: this.stock_wh, search: this.stock_search }, callback: (r) => { lastRows = (r && r.message) || []; const $wrap = $body.find('#inv-table-wrap'); if (!lastRows.length) { $wrap.html('<div class="text-muted">No inventory records found.</div>'); return; } const cards = lastRows.map(it => { const avail = it.available_qty != null ? it.available_qty : (flt(it.actual_qty) - flt(it.reserved_qty)); const img = it.image ? `<img src="${frappe.utils.escape_html(it.image)}" style="width:36px;height:36px;object-fit:cover;border-radius:6px;" />` : '<span style="font-size:20px;">📦</span>'; const hideCost = this.settings.hide_costs_for_staff && !this.is_admin; const valHtml = hideCost ? '' : `<span>Value: <strong>₹${flt(it.stock_value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</strong></span>`; return `<div class="fr-mobile-card"><div class="fr-mobile-card-top"><div style="display:flex;align-items:center;gap:8px;min-width:0;">${img}<strong>${frappe.utils.escape_html(it.item_code)}</strong></div><span class="fr-pill" style="background:#e0e7ff;color:#3730a3;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;">${frappe.utils.escape_html(it.warehouse || '')}</span></div><div class="fr-mobile-card-mid"><div style="width:100%;font-weight:600;color:inherit;">${frappe.utils.escape_html(it.item_name || '')}</div><span>Actual: <strong>${flt(it.actual_qty)}</strong></span><span>Reserved: <strong>${flt(it.reserved_qty)}</strong></span><span>Available: <strong>${flt(avail)}</strong></span>${valHtml}</div></div>`; }).join(''); $wrap.html(`<div style="display:flex;flex-direction:column;gap:4px;">${cards}</div>`); } }); }; $body.find('#inv-filter-btn').on('click', loadInv); $body.find('#inv-search').on('keypress', (e) => { if (e.which === 13) loadInv(); }); $body.find('#inv-csv-btn').on('click', () => { this.download_csv('inventory_overview.csv', ['Item Code', 'Item Name', 'Warehouse', 'Actual', 'Reserved', 'Available', 'Value INR'], lastRows.map(it => [it.item_code, it.item_name || '', it.warehouse || '', flt(it.actual_qty), flt(it.reserved_qty), flt(it.available_qty != null ? it.available_qty : (flt(it.actual_qty) - flt(it.reserved_qty))), flt(it.stock_value)])); }); loadInv(); } render_more_view() { const $el = this.page.main.find('#fr-more-view'); if (!$el.length) return; if (!this.more_sub) this.more_sub = 'labels'; $el.html('<div id="fr-more-body" class="fr-card"><div class="fr-card-body"></div></div>'); const $body = $el.find('#fr-more-body .fr-card-body'); if (this.more_sub === 'labels') { $body.html('<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:14px;"><input type="text" id="lbl-search" class="form-control" style="max-width:260px;" placeholder="Search Item Code / Name..." /><button type="button" id="lbl-search-btn" class="fr-btn-primary">Search</button><input type="text" id="lbl-bin-input" class="form-control" style="max-width:220px;" placeholder="Bin / Warehouse..." /><button type="button" id="btn-lbl-bin" class="fr-btn-ghost">Print Bin Label</button><button type="button" id="btn-bulk-import-bins" class="fr-btn-ghost">&#128230; Bulk Import Bins</button></div><div id="lbl-table-wrap" class="text-muted">Loading items...</div>'); const loadLbl = () => { const q = ($body.find('#lbl-search').val() || '').trim(); frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.get_label_printing_items', args: { search: q }, callback: (r) => { const list = (r && r.message) || []; const $w = $body.find('#lbl-table-wrap'); if (!list.length) { $w.html('<div class="text-muted">No items found.</div>'); return; } const trs = list.map(it => '<tr><td><strong>' + frappe.utils.escape_html(it.item_code || it.name || '') + '</strong></td><td>' + frappe.utils.escape_html(it.item_name || '') + '</td><td>' + frappe.utils.escape_html(it.barcode || '') + '</td><td><button type="button" class="fr-btn-primary btn-lbl-item" data-item="' + frappe.utils.escape_html(it.item_code || it.name || '') + '">Print Item Label</button></td></tr>').join(''); $w.html('<div style="overflow-x:auto;"><table class="table table-bordered table-condensed"><thead><tr><th>Item Code</th><th>Item Name</th><th>Barcode</th><th>Action</th></tr></thead><tbody>' + trs + '</tbody></table></div>'); $w.find('.btn-lbl-item').on('click', (e) => { const ic = $(e.currentTarget).data('item'); window.open('/printview?doctype=Item&name=' + encodeURIComponent(ic) + '&trigger_print=1', '_blank'); }); } }); }; $body.find('#lbl-search-btn').on('click', loadLbl); $body.find('#lbl-search').on('keypress', (e) => { if (e.which === 13) loadLbl(); }); $body.find('#btn-lbl-bin').on('click', () => { const bin = ($body.find('#lbl-bin-input').val() || '').trim(); if (!bin) { frappe.show_alert({ message: 'Enter a Bin / Warehouse name', indicator: 'orange' }); return; } window.open('/printview?doctype=Warehouse&name=' + encodeURIComponent(bin) + '&trigger_print=1', '_blank'); }); $body.find('#btn-bulk-import-bins').on('click', () => { const d = new frappe.ui.Dialog({ title: 'Bulk Import Bins', fields: [{ fieldname: 'bins_text', fieldtype: 'Text', label: 'Paste Bin ID & Sequence (Tab or Comma separated)', reqd: 1 }], primary_action_label: 'Import Bins', primary_action: (vals) => { frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.bulk_import_bins', args: { bins_text: vals.bins_text }, freeze: true, callback: (r) => { const res = (r && r.message) || {}; frappe.show_alert({ message: 'Imported ' + (res.total || 0) + ' bins (' + (res.created || 0) + ' created, ' + (res.updated || 0) + ' updated)', indicator: 'green' }); d.hide(); this.preload_warehouses(); this.render_more_view(); } }); } }); d.show(); }); loadLbl(); } else if (this.more_sub === 'movements') { $body.html('<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:14px;"><input type="text" id="mov-search" class="form-control" style="max-width:260px;" placeholder="Filter Item / Warehouse..." /><button type="button" id="mov-load-btn" class="fr-btn-primary">Refresh</button><button type="button" id="mov-csv-btn" class="fr-btn-ghost">Export CSV</button></div><div id="mov-table-wrap" class="text-muted">Loading stock movements...</div>'); let movRows = []; const loadMov = () => { const q = ($body.find('#mov-search').val() || '').trim(); frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.get_stock_movements', args: { search: q, limit: 50 }, callback: (r) => { movRows = (r && r.message) || []; const $w = $body.find('#mov-table-wrap'); if (!movRows.length) { $w.html('<div class="text-muted">No stock movements found.</div>'); return; } const trs = movRows.map(m => '<tr><td>' + frappe.utils.escape_html((m.posting_date || '') + ' ' + (m.posting_time || '')) + '</td><td><strong>' + frappe.utils.escape_html(m.item_code || '') + '</strong></td><td>' + frappe.utils.escape_html(m.warehouse || '') + '</td><td>' + flt(m.actual_qty) + '</td><td>' + frappe.utils.escape_html((m.voucher_type || '') + ' ' + (m.voucher_no || '')) + '</td><td>' + (m.voucher_type === 'Stock Entry' ? '<button type="button" class="btn btn-xs btn-warning mov-rev-btn" data-se="' + frappe.utils.escape_html(m.voucher_no || '') + '">↩️ Reverse</button>' : '') + '</td></tr>').join(''); $w.html('<div style="overflow-x:auto;"><table class="table table-bordered table-condensed"><thead><tr><th>Date</th><th>Item</th><th>Warehouse</th><th>Qty</th><th>Voucher</th><th>Action</th></tr></thead><tbody>' + trs + '</tbody></table></div>'); $w.find('.mov-rev-btn').on('click', (ev) => { const se = $(ev.currentTarget).attr('data-se'); frappe.confirm('Reverse Stock Entry ' + se + '?', () => { frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.reverse_stock_entry', args: { stock_entry_name: se }, freeze: true, callback: (res) => { if (!res.exc) { frappe.show_alert({ message: 'Reversed: ' + se, indicator: 'green' }); loadMov(); } } }); }); }); } }); }; $body.find('#mov-load-btn').on('click', loadMov); $body.find('#mov-search').on('keypress', (e) => { if (e.which === 13) loadMov(); }); $body.find('#mov-csv-btn').on('click', () => { this.download_csv('stock_movements.csv', ['Date', 'Item', 'Warehouse', 'Qty', 'Voucher'], movRows.map(m => [(m.posting_date || '') + ' ' + (m.posting_time || ''), m.item_code || '', m.warehouse || '', flt(m.actual_qty), (m.voucher_type || '') + ' ' + (m.voucher_no || '')])); }); loadMov(); } else if (this.more_sub === 'settings' && this.is_admin) { $body.html('<div class="p-3" style="margin-bottom:24px;"><button type="button" class="fr-btn-primary" id="btn-more-admin-settings">Open Admin Settings</button></div>'); $body.find('#btn-more-admin-settings').on('click', () => this.open_settings_modal()); } else if (this.more_sub === 'alerts') { $body.html('<div class="text-muted">Loading Alerts...</div>'); frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.get_notification_center', callback: (r) => { const list = (r && r.message && (r.message.alerts || r.message.notifications || r.message)) || []; if (!Array.isArray(list) || !list.length) { $body.html('<h4 style="margin:0 0 12px 0;">🔔 Alerts</h4><div class="text-muted">No alerts.</div>'); return; } const items = list.map(a => '<div style="padding:10px;border:1px solid #e2e8f0;border-radius:8px;margin-bottom:8px;"><strong>' + frappe.utils.escape_html(a.title || a.type || 'Alert') + '</strong><div style="font-size:13px;color:#475569;">' + frappe.utils.escape_html(a.message || a.description || JSON.stringify(a)) + '</div></div>').join(''); $body.html('<h4 style="margin:0 0 12px 0;">🔔 Alerts</h4>' + items); } }); } else if (this.more_sub === 'offline_sync') { const renderQueue = () => { let q = []; try { q = JSON.parse(localStorage.getItem('fr_offline_queue') || '[]'); } catch (e) { q = []; } const rows = q.map((item, idx) => '<tr><td>' + (idx + 1) + '</td><td>' + frappe.utils.escape_html(item.method || item.action || 'Action') + '</td><td><small>' + frappe.utils.escape_html(JSON.stringify(item.args || item)) + '</small></td></tr>').join(''); $body.html('<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;"><h4 style="margin:0;">📡 Offline Sync (' + q.length + ' queued)</h4><button type="button" id="btn-sync-now" class="fr-btn-primary">🔄 Sync Now</button></div>' + (q.length ? '<div style="overflow-x:auto;"><table class="table table-bordered table-condensed"><thead><tr><th>#</th><th>Method</th><th>Payload</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : '<div class="text-muted">Offline queue is empty.</div>')); $body.find('#btn-sync-now').on('click', async () => { if (!q.length) { frappe.show_alert({ message: 'Queue is empty', indicator: 'blue' }); return; } const remaining = []; for (const item of q) { try { await new Promise((resolve, reject) => frappe.call({ method: item.method, args: item.args || {}, callback: (r) => r.exc ? reject(r.exc) : resolve(r), error: reject })); } catch (e) { remaining.push(item); } } localStorage.setItem('fr_offline_queue', JSON.stringify(remaining)); frappe.show_alert({ message: 'Sync complete. Remaining: ' + remaining.length, indicator: remaining.length ? 'orange' : 'green' }); renderQueue(); }); }; renderQueue(); } } switch_mode(mode) { if (mode === 'home') { this.switch_nav('dashboard'); return; } this.nav_tab = 'moves'; this.moves_sub = mode; this.render_sidebar(); this.page.main.find('.fr-nav-item').removeClass('active'); this.page.main.find('.fr-nav-item[data-nav="moves"]').addClass('active'); ['dashboard', 'scan', 'stock', 'more'].forEach(t => this.page.main.find('#fr-' + t + '-view').hide()); this.page.main.find('#fr-moves-view').show();
    this.app_mode = mode;
    const views = {
      home: '#fr-home-view',
      dispatch: '#fr-dispatch-view',
      receipt: '#fr-receipt-view',
      adjustment: '#fr-adjustment-view',
            returns: '#fr-returns-view', replenish: '#fr-replenish-view'
    };
    Object.keys(views).forEach(k => {
      this.page.main.find(views[k]).toggle(k === mode || (k === 'dispatch' && (mode === 'pick' || mode === 'pack' || mode === 'insights')) || (k === 'adjustment' && mode === 'bin_transfer')); this.page.main.find('#fr-pick-workspace').toggle(mode === 'pick' || mode === 'dispatch'); this.page.main.find('#pack-section-anchor').toggle(mode === 'pack'); this.page.main.find('#fr-insights-section').toggle(mode === 'insights');
    });
    

    if (mode === 'home') {
      this.render_home_view();
    } else if (mode === 'pick' || mode === 'dispatch') {
      this.render_picklist_section();
      } else if (mode === 'pack') { this.render_pack_section();
      } else if (mode === 'insights') { this.render_insights_section();
    } else if (mode === 'receipt') {
      this.render_receipt_view();
    } else if (mode === 'adjustment') {
      this.render_adjustment_view();
    } else if (mode === 'returns') {
            this.render_returns_view(); } else if (mode === 'bin_transfer') { this.adj_sub = 'bin_transfer'; const $adj = this.page.main.find('#fr-adjustment-view'); $adj.html('<div class="fr-card"><div class="fr-card-body" id="fr-bt-body"></div></div>'); this.render_bin_transfer($adj.find('#fr-bt-body')); } else if (mode === 'replenish') { this.render_replenish_view();
    }
  }

  render_home_view() {
    const container = this.page.main.find('#fr-home-view');
    container.html('<div class="fr-card"><div class="fr-card-body text-center text-muted py-4">Loading warehouse modes...</div></div>');
    frappe.call({
      method: 'warehouse_barcode.warehouse_barcode.api.get_home_counts',
      callback: (r) => {
        const c = r.message || {};
        container.html(`
                    <div class="fr-card mb-3">
                        <div class="fr-card-body">
                            <div class="d-flex align-items-center" style="gap:8px;">
                                <input type="text" id="home-universal-scan" class="form-control" placeholder="🔍 Universal Scan (Pick List, PO, Delivery Note, Item, Warehouse)..." />
                                <button type="button" id="btn-home-universal-scan" class="fr-btn-primary">Scan</button>
                            </div>
                        </div>
                    </div>
          <div class="fr-home-grid">
            <div class="fr-mode-card" data-mode="dispatch">
              <div>
                <div class="fr-mode-card-title">📦 Dispatch</div>
                <div class="fr-mode-card-desc">Pick Lists, Packing Station, Barcode Verification & Delivery Labels</div>
              </div>
              <div class="fr-count-pills">
                <span class="fr-count-pill">${c.ready_to_pick ?? 0} Ready to Pick</span>
                <span class="fr-count-pill">${c.active_picklists ?? 0} Active Pick Lists</span>
              </div>
            </div>
            <div class="fr-mode-card" data-mode="receipt">
              <div>
                <div class="fr-mode-card-title">📥 Receipt</div>
                <div class="fr-mode-card-desc">Receive Purchase Orders, GRN Slips & Put-Away Transfers</div>
              </div>
              <div class="fr-count-pills">
                <span class="fr-count-pill">${c.pending_pos ?? 0} Pending Purchase Orders</span>
              </div>
            </div>
            <div class="fr-mode-card" data-mode="adjustment">
              <div>
                <div class="fr-mode-card-title">⚖️ Adjustment</div>
                <div class="fr-mode-card-desc">Bin Transfers, Physical Stock Count, Damage Write-Off & Bin Labels</div>
              </div>
              <div class="fr-count-pills">
                <span class="fr-count-pill">${c.warehouses_count ?? 0} Active Warehouses/Bins</span>
              </div>
            </div>
                        <div class="fr-mode-card" data-mode="returns">
                            <div>
                                <div class="fr-mode-card-title">↩️ Returns</div>
                                <div class="fr-mode-card-desc">Customer Sales Returns & Restocking from Delivery Notes</div>
                            </div>
                            <div class="fr-count-pills">
                                <span class="fr-count-pill">Delivery Note Return</span>
                            </div>
                        </div>
          </div>
        `);
        container.find('.fr-mode-card').on('click', (e) => {
          this.switch_mode($(e.currentTarget).data('mode'));
        });

                const s = this.settings || {};
                container.find('[data-mode="dispatch"]').toggle(s.enable_dispatch !== false);
                container.find('[data-mode="receipt"]').toggle(s.enable_receipt !== false);
                container.find('[data-mode="adjustment"]').toggle(s.enable_adjustment !== false);
                container.find('[data-mode="returns"]').toggle(s.enable_returns !== false);
                $('#fr-mode-switcher [data-mode="dispatch"]').toggle(s.enable_dispatch !== false);
                $('#fr-mode-switcher [data-mode="receipt"]').toggle(s.enable_receipt !== false);
                $('#fr-mode-switcher [data-mode="adjustment"]').toggle(s.enable_adjustment !== false);
                $('#fr-mode-switcher [data-mode="returns"]').toggle(s.enable_returns !== false);
                const runUniversalScan = () => {
                    const code = (container.find('#home-universal-scan').val() || '').trim();
                    if (!code) return;
                    frappe.call({
                        method: 'warehouse_barcode.warehouse_barcode.api.resolve_barcode',
                        args: { barcode: code },
                        callback: (res) => {
                            const d = res && res.message;
                            if (!d || !d.type) {
                                frappe.show_alert({ message: 'Barcode not recognized', indicator: 'orange' });
                                return;
                            }
                            if (d.type === 'Pick List') {
                                this.switch_mode('dispatch');
                            } else if (d.type === 'Purchase Order') {
                                this.switch_mode('receipt');
                            } else if (d.type === 'Delivery Note') {
                                this.switch_mode('returns');
                            } else if (d.type === 'Tracking') { if (d.sales_order) { this.show_sales_order_modal(d.sales_order); } else if (d.delivery_note) { this.switch_mode('returns'); this.page.main.find('#ret-dn-input').val(d.delivery_note); this.page.main.find('#btn-ret-load-dn').click(); } } else {
                                frappe.show_alert({ message: `${d.type}: ${d.name || (d.item && d.item.item_code) || code}`, indicator: 'blue' });
                            }
                        }
                    });
                };
                container.find('#btn-home-universal-scan').on('click', runUniversalScan);
                container.find('#home-universal-scan').on('keypress', (e) => {
                    if (e.which === 13) runUniversalScan();
                });
  }
});
  }

    render_returns_view() {
        const container = this.page.main.find('#fr-returns-view');
        const whOptions = this.warehouse_options();
        let itemsHtml = '';
        if (!this.return_mode) this.return_mode = 'customer'; if (this.return_dn || this.return_pr) {
            const rows = (this.return_items || []).map((it, idx) => `
                <div class="d-flex justify-content-between align-items-center py-2 border-bottom">
                    <div><div style="display:flex;align-items:center;">${this.render_thumb(it.image)}<div>
                        <div class="font-weight-bold">${it.item_code} - ${it.item_name || ''}</div>
                        <div class="text-muted small">Delivered: ${it.qty} | Returnable: ${it.returnable_qty} ${it.uom || ''}</div>
                    </div></div></div>
                    <div class="d-flex align-items-center" style="gap:6px;">
                        <button type="button" class="fr-btn-ghost btn-ret-minus" data-idx="${idx}">-</button>
                        <span class="font-weight-bold ret-qty-val" style="min-width:28px;text-align:center;">${it.return_qty || 0}</span>
                        <button type="button" class="fr-btn-ghost btn-ret-plus" data-idx="${idx}">+</button>
                    </div>
                </div>
            `).join('');
            itemsHtml = `
                <div class="fr-card mt-3">
                    <div class="fr-card-body">
                        <div class="d-flex justify-content-between align-items-center mb-2">
                            <div>
                                <div class="font-weight-bold">${this.return_pr ? 'PR: ' + this.return_pr.name : 'DN: ' + this.return_dn.name}</div>
                                <div class="text-muted small">${(this.return_pr ? (this.return_pr.supplier_name || this.return_pr.supplier || '') : (this.return_dn.customer_name || this.return_dn.customer || ''))} | ${(this.return_pr ? this.return_pr.posting_date : this.return_dn.posting_date) || ''}</div>
                            </div>
                        </div>
                        <div class="form-group mb-3">
                            <label class="small font-weight-bold">Target Return Warehouse (Optional)</label>
                            <select id="ret-target-wh" class="form-control">
                                <option value="">-- Original Warehouse --</option>
                                ${whOptions}
                            </select>
                        </div>
                        <div class="form-group mb-3"><label class="small font-weight-bold">Return Condition</label><select id="ret-condition" class="form-control"><option>Good - Restock</option><option>Refurbish</option><option>Damaged - Scrap</option></select></div><div>${rows || '<div class="text-muted">No returnable items found.</div>'}</div>
                        <div class="mt-3">
                            <button type="button" id="btn-ret-submit" class="fr-btn-primary">${this.return_pr ? 'Submit Supplier Return' : 'Create Sales Return'}</button>
                        </div>
                    </div>
                </div>
            `;
        }
        container.html(`
            <div class="fr-card">
                <div class="fr-card-body">
                    <h4 class="mb-3">↩️ ${this.return_mode === 'supplier' ? 'Supplier Purchase Return' : 'Customer Sales Return'}</h4><div style="display:flex;gap:8px;margin-bottom:12px;"><button type="button" class="${this.return_mode === 'supplier' ? 'fr-btn-ghost' : 'fr-btn-primary'} btn-ret-mode" data-mode="customer">Customer Return</button><button type="button" class="${this.return_mode === 'supplier' ? 'fr-btn-primary' : 'fr-btn-ghost'} btn-ret-mode" data-mode="supplier">Supplier Return</button></div>
                    <div class="d-flex align-items-center" style="gap:8px;">
                        <input type="text" id="ret-dn-input" class="form-control" placeholder="${this.return_mode === 'supplier' ? 'Enter Purchase Receipt (PR-...)...' : 'Scan Delivery Note or Tracking ID...'}" value="${this.return_pr ? this.return_pr.name : (this.return_dn ? this.return_dn.name : '')}" />
                        <button type="button" id="btn-ret-load-dn" class="fr-btn-primary">Load DN</button>
                    </div>
                </div>
            </div>
            ${itemsHtml}
        `);
        container.find('.btn-ret-mode').on('click', (e) => { this.return_mode = $(e.currentTarget).data('mode'); this.return_dn = null; this.return_pr = null; this.return_items = []; this.render_returns_view(); }); const loadDn = () => {
            const code = (container.find('#ret-dn-input').val() || '').trim();
            if (!code) return; if (this.return_mode === 'supplier' || code.toUpperCase().startsWith('PR-')) { this.return_mode = 'supplier'; frappe.call({ method: 'frappe.client.get', args: { doctype: 'Purchase Receipt', name: code }, callback: (r) => { if (r && r.message) { this.return_pr = r.message; this.return_dn = null; this.return_items = (r.message.items || []).map(it => ({ item_code: it.item_code, item_name: it.item_name, qty: it.qty, warehouse: it.warehouse, returnable_qty: Math.max(0, (it.qty || 0) - Math.abs(it.returned_qty || 0)), return_qty: 0 })); this.render_returns_view(); } } }); return; }
            frappe.call({
                method: 'warehouse_barcode.warehouse_barcode.api.get_returnable_delivery_note',
                args: { code },
                callback: (r) => {
                    if (r && r.message) {
                        this.return_dn = r.message;
                        this.return_items = (r.message.items || []).map(it => Object.assign({}, it, { return_qty: 0 }));
                        this.render_returns_view();
                    }
                }
            });
        };
        container.find('#btn-ret-load-dn').on('click', loadDn);
        container.find('#ret-dn-input').on('keypress', (e) => {
            if (e.which === 13) loadDn();
        });
        container.find('.btn-ret-minus').on('click', (e) => {
            const idx = parseInt($(e.currentTarget).data('idx'), 10);
            const it = this.return_items[idx];
            if (it && it.return_qty > 0) {
                it.return_qty -= 1;
                this.render_returns_view();
            }
        });
        container.find('.btn-ret-plus').on('click', (e) => {
            const idx = parseInt($(e.currentTarget).data('idx'), 10);
            const it = this.return_items[idx];
            if (it && it.return_qty < (it.returnable_qty || 0)) {
                it.return_qty += 1;
                this.render_returns_view();
            }
        });
        container.find('#btn-ret-submit').on('click', () => {
            const selected = (this.return_items || []).filter(it => (it.return_qty || 0) > 0).map(it => ({
                item_code: it.item_code,
                qty: it.return_qty
            }));
            if (!selected.length) {
                frappe.show_alert({ message: 'Select at least 1 item to return', indicator: 'orange' });
                return;
            }
            const target_warehouse = container.find('#ret-target-wh').val() || ''; const return_condition = container.find('#ret-condition').val() || 'Good - Restock';
            frappe.call({
                method: this.return_pr ? 'warehouse_barcode.warehouse_barcode.api.create_supplier_return' : 'warehouse_barcode.warehouse_barcode.api.create_sales_return',
                args: {
                    delivery_note_name: this.return_dn ? this.return_dn.name : undefined, purchase_receipt_name: this.return_pr ? this.return_pr.name : undefined,
                    items_json: JSON.stringify(selected),
                    target_warehouse, return_condition
                },
                callback: (r) => {
                    if (r && r.message) {
                        frappe.show_alert({ message: `Sales Return ${r.message.name || ''} created`, indicator: 'green' });
                        this.return_dn = null;
                        this.return_items = [];
                        this.render_returns_view(); if (this.settings && this.settings.enable_credit_note_button && r.message.name) { const retName = r.message.name; const cnWrap = $('<div class="mt-3"><button type="button" id="btn-create-credit-note" class="fr-btn-primary">🧾 Create &amp; Print Credit Note</button></div>'); container.append(cnWrap); cnWrap.find('#btn-create-credit-note').on('click', () => { frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.create_credit_note_from_return', args: { return_dn_name: retName }, freeze: true, callback: (res) => { const cnName = (res.message && (res.message.name || res.message)) || ''; if (cnName) { frappe.show_alert({ message: 'Credit Note ' + cnName + ' created', indicator: 'green' }); window.open('/printview?doctype=Sales%20Invoice&name=' + encodeURIComponent(cnName) + '&trigger_print=1', '_blank'); } } }); }); }
                    }
                }
            });
        });
    }
  render_receipt_view() {
    const container = this.page.main.find('#fr-receipt-view');
    container.html(`
      <div class="fr-card">
        <div class="fr-card-body">
          <div class="fr-subtabs">
            <button type="button" class="fr-subtab-btn ${this.receipt_tab === 'receive_po' ? 'active' : ''}" data-rtab="receive_po">📥 Receive PO</button>
            <button type="button" class="fr-subtab-btn ${this.receipt_tab === 'putaway' ? 'active' : ''}" data-rtab="putaway">🚚 Put-Away Transfer</button> <button type="button" class="fr-subtab-btn ${this.receipt_tab === 'direct_receipt' ? 'active' : ''}" data-rtab="direct_receipt">📦 Direct Receipt (No PO)</button>
          </div>
          <div id="rcpt-tab-body"></div>
        </div>
      </div>
    `);
    container.find('.fr-subtab-btn').on('click', (e) => {
      this.receipt_tab = $(e.currentTarget).data('rtab');
      this.render_receipt_view();
    });
    if (this.receipt_tab === 'receive_po') {
      this.render_receive_po(container.find('#rcpt-tab-body'));
    } else {
      if (this.receipt_tab === 'direct_receipt') { this.render_direct_receipt(container.find('#rcpt-tab-body')); } else { this.render_putaway_transfer(container.find('#rcpt-tab-body')); }
    }
  }

  render_receive_po(body) {
    if (this.active_po) {
      const po = this.active_po; if (!po._cache_restored) { po._cache_restored = true; try { const raw = localStorage.getItem(`fr_rcpt_cache_${this.active_po.name}`); if (raw) { const c = JSON.parse(raw); (po.items || []).forEach(x => { if (c[x.item_code]) x.scanned_qty = Math.min(x.pending_qty, c[x.item_code]); }); } } catch (e) {} }
      const wh_opts = this.warehouse_options(this.rcpt_target_wh || this.settings.default_receiving_warehouse || '');
      const rows = (po.items || []).map((it, idx) => `
        <tr>
          <td><div style="display:flex;align-items:center;">${this.render_thumb(it.image)}<div><strong>${frappe.utils.escape_html(it.item_code)}</strong><br><small class="text-muted">${frappe.utils.escape_html(it.item_name || '')}</small></div></div></td>
          <td>${it.pending_qty} ${frappe.utils.escape_html(it.uom || '')}</td>
          <td><strong>${it.scanned_qty || 0}</strong></td>
          <td>
            <button type="button" class="fr-stepper-btn rcpt-dec" data-idx="${idx}">-</button>
            <button type="button" class="fr-stepper-btn rcpt-inc" data-idx="${idx}">+</button>
          </td>
        </tr>
      `).join('');

      body.html(`
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
          <div>
            <h4 style="margin:0;">PO: ${frappe.utils.escape_html(po.name)}</h4>
            <small class="text-muted">${frappe.utils.escape_html(po.supplier_name || po.supplier || '')}</small>
          </div>
          <button type="button" class="btn btn-default btn-sm" id="rcpt-back-btn">← Back to Pending POs</button>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
          <input type="text" id="rcpt-scan-input" class="form-control" style="max-width:340px;" placeholder="Scan item barcode or enter item code...">
          <select id="rcpt-target-wh" class="form-control" style="max-width:280px;" ${this.settings.default_receiving_warehouse && this.settings.lock_receiving_warehouse && !this.is_admin ? 'disabled' : ''}>
            <option value="">Default PO Warehouse</option>
            ${wh_opts}
          </select>
        </div>
        <div class="fr-table-wrap">
          <table class="fr-table">
            <thead><tr><th>Item</th><th>Pending</th><th>Scanned</th><th>Qty</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        <div id="rcpt-submit-result" style="margin-top:14px;"></div>
        <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap;">
          <input type="text" id="rcpt-supp-inv" class="form-control" placeholder="Supplier Invoice/Challan No" style="max-width:240px;" /><label style="margin:0;display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" id="rcpt-hold-qc"> Hold for QC (Draft)</label><button type="button" class="btn btn-primary" id="rcpt-submit-btn">Submit Purchase Receipt</button>
        </div>
      `);

      body.find('#rcpt-back-btn').on('click', () => {
        this.active_po = null;
        this.render_receipt_view();
      });
      body.find('#rcpt-target-wh').on('change', (e) => {
        this.rcpt_target_wh = $(e.currentTarget).val();
      });
      body.find('.rcpt-inc').on('click', (e) => {
        const idx = $(e.currentTarget).data('idx');
        const it = this.active_po.items[idx];
        if ((it.scanned_qty || 0) >= it.pending_qty) {
          frappe.show_alert({ message: `Over-receipt prevented for ${it.item_code} (max ${it.pending_qty})`, indicator: 'orange' });
          return;
        }
        it.scanned_qty = (it.scanned_qty || 0) + 1;
        this.render_receive_po(body);
      });
      body.find('.rcpt-dec').on('click', (e) => {
        const idx = $(e.currentTarget).data('idx');
        const it = this.active_po.items[idx];
        it.scanned_qty = Math.max(0, (it.scanned_qty || 0) - 1);
        this.render_receive_po(body);
      });
      body.find('#rcpt-scan-input').on('keydown', (e) => {
        if (e.key !== 'Enter') return;
        const code = $(e.currentTarget).val().trim();
        if (!code) return;
        $(e.currentTarget).val('');
        frappe.call({
          method: 'warehouse_barcode.warehouse_barcode.api.resolve_barcode',
          args: { barcode: code },
          callback: (r) => {
            const res = r.message;
            const item_code = res && res.type === 'Item' ? res.item_code : code;
            const match = (this.active_po.items || []).find(x => x.item_code === item_code && (x.scanned_qty || 0) < x.pending_qty);
            if (!match) {
              const anyMatch = (this.active_po.items || []).find(x => x.item_code === item_code);
              frappe.show_alert({
                message: anyMatch ? `Over-receipt prevented: ${item_code} already at pending qty` : `Item ${code} not found on PO`,
                indicator: 'red'
              });
              return;
            }
            match.scanned_qty = (match.scanned_qty || 0) + 1; try { const c = {}; (this.active_po.items || []).forEach(x => { if (x.scanned_qty > 0) c[x.item_code] = x.scanned_qty; }); localStorage.setItem(`fr_rcpt_cache_${this.active_po.name}`, JSON.stringify(c)); } catch (e) {}
            frappe.show_alert({ message: `Scanned ${match.item_code} (${match.scanned_qty}/${match.pending_qty})`, indicator: 'green' });
            this.render_receive_po(body);
          }
        });
      });
      body.find('#rcpt-submit-btn').on('click', () => {
        const items_to_recv = (this.active_po.items || [])
          .filter(x => (x.scanned_qty || 0) > 0)
          .map(x => ({ po_detail: x.po_detail, item_code: x.item_code, qty: x.scanned_qty }));
        if (!items_to_recv.length) {
          frappe.msgprint('Please scan at least one item before submitting.');
          return;
        }
        frappe.call({
          method: 'warehouse_barcode.warehouse_barcode.api.create_purchase_receipt_from_scan',
          args: {
            po_name: this.active_po.name,
            items_json: JSON.stringify(items_to_recv),
            target_warehouse: body.find('#rcpt-target-wh').val() || ''
          },
          freeze: true,
          callback: (r) => { try { localStorage.removeItem(`fr_rcpt_cache_${this.active_po.name}`); } catch (e) {}
            const pr = r.message && r.message.purchase_receipt;
            if (!pr) return;
            frappe.show_alert({ message: `Purchase Receipt ${pr} created!`, indicator: 'green' });
            body.find('#rcpt-submit-result').html(`
              <div class="alert alert-success" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
                <span><strong>Purchase Receipt ${frappe.utils.escape_html(pr)}</strong> created successfully.</span>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  <a class="btn btn-sm btn-default" target="_blank" href="/printview?doctype=Purchase%20Receipt&name=${encodeURIComponent(pr)}&trigger_print=1&format=Barcode%20GRN%20Slip">Print A5/A6 GRN Slip</a>
                  <a class="btn btn-sm btn-primary" target="_blank" href="/printview?doctype=Purchase%20Receipt&name=${encodeURIComponent(pr)}&trigger_print=1&format=Item%20Barcode%20Label">Print Item Barcode Labels</a>
                </div>
              </div>
            `);
          }
        });
      });
      return;
    }

    body.html(`
      <div style="display:flex;gap:10px;margin-bottom:14px;flex-wrap:wrap;">
        <input type="text" id="rcpt-search-input" class="form-control" style="max-width:360px;" placeholder="Search or scan PO number / supplier..." value="${frappe.utils.escape_html(this.rcpt_search || '')}">
        <button type="button" class="btn btn-default" id="rcpt-search-btn">Search</button>
      </div>
      <div id="rcpt-po-list"><div class="text-muted">Loading pending purchase orders...</div></div>
    `);

    const load_pos = (search) => {
      frappe.call({
        method: 'warehouse_barcode.warehouse_barcode.api.get_pending_purchase_orders',
        args: { search: search || '' },
        callback: (r) => {
          const pos = r.message || [];
          if (!pos.length) {
            body.find('#rcpt-po-list').html('<div class="text-muted py-3">No pending purchase orders found.</div>');
            return;
          }
          const rows = pos.map((p, idx) => `
            <tr>
              <td><strong>${frappe.utils.escape_html(p.name)}</strong></td>
              <td>${frappe.utils.escape_html(p.supplier_name || p.supplier || '')}</td>
              <td>${frappe.utils.escape_html(p.schedule_date || p.transaction_date || '')}</td>
              <td>${(p.items || []).length} items</td>
              <td style="text-align:right;"><button type="button" class="btn btn-sm btn-primary rcpt-open-po" data-idx="${idx}">Receive →</button></td>
            </tr>
          `).join('');
          body.find('#rcpt-po-list').html(`
            <div class="fr-table-wrap">
              <table class="fr-table">
                <thead><tr><th>PO</th><th>Supplier</th><th>Date</th><th>Items</th><th></th></tr></thead>
                <tbody>${rows}</tbody>
              </table>
            </div>
          `);
          body.find('.rcpt-open-po').on('click', (e) => {
            const po = pos[$(e.currentTarget).data('idx')];
            this.active_po = Object.assign({}, po, {
              items: (po.items || []).map(it => Object.assign({}, it, { scanned_qty: 0 }))
            });
            this.render_receive_po(body);
          });
        }
      });
    };

    body.find('#rcpt-search-btn').on('click', () => {
      this.rcpt_search = body.find('#rcpt-search-input').val().trim();
      load_pos(this.rcpt_search);
    });
    body.find('#rcpt-search-input').on('keydown', (e) => {
      if (e.key === 'Enter') {
        this.rcpt_search = $(e.currentTarget).val().trim();
        load_pos(this.rcpt_search);
      }
    });
    load_pos(this.rcpt_search || '');
  }

  render_putaway_transfer(body) {
    const wh_opts = this.warehouse_options();
    const rows = (this.putaway_items || []).map((it, idx) => `
      <tr>
        <td><strong>${frappe.utils.escape_html(it.item_code)}</strong><br><small class="text-muted">${frappe.utils.escape_html(it.item_name || '')}</small></td>
        <td><strong>${it.qty}</strong></td>
        <td>
          <button type="button" class="fr-stepper-btn pa-dec" data-idx="${idx}">-</button>
          <button type="button" class="fr-stepper-btn pa-inc" data-idx="${idx}">+</button>
        </td>
      </tr>
    `).join('');

    body.html(`
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-bottom:14px;">
        <div>
          <label>Source (Staging) Warehouse</label>
          <select id="pa-src-wh" class="form-control">${this.warehouse_options(this.pa_src_wh || '')}</select>
        </div>
        <div>
          <label>Target (Storage) Warehouse</label>
          <select id="pa-tgt-wh" class="form-control">${this.warehouse_options(this.pa_tgt_wh || '')}</select>
        </div>
      </div>
      <div style="margin-bottom:14px;">
        <input type="text" id="pa-scan-input" class="form-control" style="max-width:380px;" placeholder="Scan or enter item barcode to add...">
      </div>
      <div class="fr-table-wrap">
        <table class="fr-table">
          <thead><tr><th>Item</th><th>Qty</th><th>Adjust</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="3" class="text-center text-muted py-3">Scan items to put away</td></tr>'}</tbody>
        </table>
      </div>
      <div style="margin-top:14px;">
        <button type="button" class="btn btn-primary" id="pa-submit-btn">Confirm Put-Away Transfer</button>
      </div>
    `);

    body.find('#pa-src-wh').on('change', (e) => { this.pa_src_wh = $(e.currentTarget).val(); });
    body.find('#pa-tgt-wh').on('change', (e) => { this.pa_tgt_wh = $(e.currentTarget).val(); });
    body.find('.pa-inc').on('click', (e) => {
      const idx = $(e.currentTarget).data('idx');
      this.putaway_items[idx].qty += 1;
      this.render_putaway_transfer(body);
    });
    body.find('.pa-dec').on('click', (e) => {
      const idx = $(e.currentTarget).data('idx');
      if (this.putaway_items[idx].qty <= 1) this.putaway_items.splice(idx, 1);
      else this.putaway_items[idx].qty -= 1;
      this.render_putaway_transfer(body);
    });
    body.find('#pa-scan-input').on('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const code = $(e.currentTarget).val().trim();
      if (!code) return;
      $(e.currentTarget).val('');
      frappe.call({
        method: 'warehouse_barcode.warehouse_barcode.api.resolve_barcode',
        args: { barcode: code },
        callback: (r) => {
          const res = r.message;
          const item_code = res && res.type === 'Item' ? res.item_code : code;
          const item_name = res && res.item_name ? res.item_name : '';
          const existing = this.putaway_items.find(x => x.item_code === item_code);
          if (existing) existing.qty += 1;
          else this.putaway_items.push({ item_code, item_name, qty: 1 });
          this.render_putaway_transfer(body);
        }
      });
    });
    body.find('#pa-submit-btn').on('click', () => {
      const src = body.find('#pa-src-wh').val();
      const tgt = body.find('#pa-tgt-wh').val();
      if (!src || !tgt || src === tgt) {
        frappe.msgprint('Please select distinct Source and Target warehouses.');
        return;
      }
      if (!this.putaway_items.length) {
        frappe.msgprint('Please scan at least one item.');
        return;
      }
      frappe.call({
        method: 'warehouse_barcode.warehouse_barcode.api.create_putaway_transfer',
        args: {
          source_warehouse: src,
          target_warehouse: tgt,
          items_json: JSON.stringify(this.putaway_items)
        },
        freeze: true,
        callback: (r) => {
          const se = r.message && r.message.stock_entry;
          frappe.show_alert({ message: `Put-Away Transfer ${se || ''} completed!`, indicator: 'green' });
          this.putaway_items = [];
          this.render_putaway_transfer(body);
        }
      });
    });
  }

  render_direct_receipt(body) { this.direct_receipt_items = this.direct_receipt_items || []; const wh_opts = this.warehouse_options(this.dr_target_wh || this.settings.default_receiving_warehouse || ''); const rows = this.direct_receipt_items.map((it, idx) => `<tr><td><strong>${frappe.utils.escape_html(it.item_code)}</strong><br><small class="text-muted">${frappe.utils.escape_html(it.item_name || '')}</small></td><td><div class="input-group input-group-sm" style="width:110px;"><span class="input-group-btn"><button type="button" class="btn btn-default dr-minus" data-idx="${idx}">-</button></span><input type="number" class="form-control text-center dr-qty" data-idx="${idx}" value="${it.qty}" min="1"><span class="input-group-btn"><button type="button" class="btn btn-default dr-plus" data-idx="${idx}">+</button></span></div></td><td><button type="button" class="btn btn-xs btn-danger dr-del" data-idx="${idx}">✕</button></td></tr>`).join(''); body.html(`<div class="row" style="margin-bottom:12px;"><div class="col-sm-6"><label class="small font-weight-bold">Supplier</label><input type="text" id="dr-supplier" class="form-control" value="${frappe.utils.escape_html(this.dr_supplier || '')}" placeholder="Enter Supplier Name"></div><div class="col-sm-6"><label class="small font-weight-bold">Target Warehouse</label><select id="dr-tgt-wh" class="form-control" ${this.settings.default_receiving_warehouse && this.settings.lock_receiving_warehouse && !this.is_admin ? 'disabled' : ''}><option value="">-- Select Target Warehouse --</option>${wh_opts}</select></div></div><div class="fr-scan-box" style="margin-bottom:12px;"><input type="text" id="dr-scan-inp" class="form-control" placeholder="Scan or type item barcode to add..."></div><table class="table table-bordered table-condensed"><thead><tr><th>Item</th><th>Qty</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="3" class="text-center text-muted">No items scanned yet.</td></tr>'}</tbody></table><button type="button" id="dr-submit-btn" class="btn btn-primary" ${!this.direct_receipt_items.length ? 'disabled' : ''}>Submit Direct Receipt</button>`); body.find('#dr-supplier').on('input', (e) => { this.dr_supplier = $(e.currentTarget).val(); }); body.find('#dr-tgt-wh').on('change', (e) => { this.dr_target_wh = $(e.currentTarget).val(); }); body.find('#dr-scan-inp').on('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const code = $(e.currentTarget).val().trim(); if (!code) return; frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.resolve_barcode', args: { barcode: code }, callback: (r) => { const d = r && r.message; if (!d || !d.item_code) { this.feedback(false); frappe.show_alert({ message: 'Item not found', indicator: 'red' }); return; } this.feedback(true); const ex = this.direct_receipt_items.find(x => x.item_code === d.item_code); if (ex) { ex.qty += 1; } else { this.direct_receipt_items.push({ item_code: d.item_code, item_name: d.item_name || d.item_code, qty: 1 }); } this.render_direct_receipt(body); } }); } }); body.find('.dr-minus').on('click', (e) => { const idx = $(e.currentTarget).data('idx'); if (this.direct_receipt_items[idx].qty > 1) { this.direct_receipt_items[idx].qty -= 1; this.render_direct_receipt(body); } }); body.find('.dr-plus').on('click', (e) => { const idx = $(e.currentTarget).data('idx'); this.direct_receipt_items[idx].qty += 1; this.render_direct_receipt(body); }); body.find('.dr-qty').on('change', (e) => { const idx = $(e.currentTarget).data('idx'); this.direct_receipt_items[idx].qty = Math.max(1, parseFloat($(e.currentTarget).val()) || 1); }); body.find('.dr-del').on('click', (e) => { const idx = $(e.currentTarget).data('idx'); this.direct_receipt_items.splice(idx, 1); this.render_direct_receipt(body); }); body.find('#dr-submit-btn').on('click', () => { const supplier = (body.find('#dr-supplier').val() || '').trim(); const tgt = body.find('#dr-tgt-wh').val(); if (!supplier || !tgt) { frappe.msgprint('Please enter Supplier and select Target Warehouse.'); return; } if (!this.direct_receipt_items.length) { frappe.msgprint('Please scan at least one item.'); return; } frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.create_direct_purchase_receipt', args: { supplier: supplier, target_warehouse: tgt, items_json: JSON.stringify(this.direct_receipt_items) }, freeze: true, callback: (r) => { const pr = r.message && r.message.name; frappe.show_alert({ message: `Direct Receipt ${pr || ''} created!`, indicator: 'green' }); this.direct_receipt_items = []; this.dr_supplier = ''; this.render_direct_receipt(body); } }); }); } render_adjustment_view() { if (!this.blind_count_toggled) { this.blind_count = !!this.settings.enable_blind_count_default; }
    const container = this.page.main.find('#fr-adjustment-view');
    container.html(`
      <div class="fr-card">
        <div class="fr-card-body">
          <div class="fr-subtabs">
            <button type="button" class="fr-subtab-btn ${this.adj_tab === 'bin_transfer' ? 'active' : ''}" data-atab="bin_transfer">🔄 Bin Transfer</button>
            <button type="button" class="fr-subtab-btn ${this.adj_tab === 'stock_count' ? 'active' : ''}" data-atab="stock_count">📋 Physical Stock Count</button>
            <button type="button" class="fr-subtab-btn ${this.adj_tab === 'damage' ? 'active' : ''}" data-atab="damage">⚠️ Damage / Scrap</button>
            <button type="button" class="fr-subtab-btn ${this.adj_tab === 'bin_labels' ? 'active' : ''}" data-atab="bin_labels">🏷️ Bin Labels</button> ${this.settings.enable_manager_approval_queue ? `<button type="button" class="fr-subtab-btn ${this.adj_tab === 'approvals' ? 'active' : ''}" data-atab="approvals">✅ Pending Approvals</button>` : ''} ${this.settings.enable_low_stock_alerts ? `<button type="button" class="fr-subtab-btn ${this.adj_tab === 'low_stock' ? 'active' : ''}" data-atab="low_stock">⚠️ Low Stock</button>` : ''}
          </div>
          <div id="adj-tab-body"></div>
        </div>
      </div>
    `);
    container.find('.fr-subtab-btn').on('click', (e) => {
      this.adj_tab = $(e.currentTarget).data('atab');
      this.render_adjustment_view();
    });
    const body = container.find('#adj-tab-body');
    if (this.adj_tab === 'bin_transfer') this.render_bin_transfer(body);
    else if (this.adj_tab === 'stock_count') this.render_stock_count(body);
    else if (this.adj_tab === 'damage') this.render_damage_scrap(body); else if (this.adj_tab === 'approvals') this.render_pending_approvals(body); else if (this.adj_tab === 'low_stock') this.render_low_stock_alerts(body);
    else this.render_bin_labels(body);
  }

  render_bin_transfer(body) {
    const rows = (this.transfer_items || []).map((it, idx) => `
      <tr>
        <td><strong>${frappe.utils.escape_html(it.item_code)}</strong><br><small class="text-muted">${frappe.utils.escape_html(it.item_name || '')}</small></td>
        <td>${it.available_qty !== undefined ? it.available_qty : '-'}</td>
        <td><strong>${it.qty}</strong></td>
        <td>
          <button type="button" class="fr-stepper-btn bt-dec" data-idx="${idx}">-</button>
          <button type="button" class="fr-stepper-btn bt-inc" data-idx="${idx}">+</button>
        </td>
      </tr>
    `).join('');

    body.html(`
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-bottom:14px;">
        <div>
          <label>Source Warehouse</label>
          <select id="bt-src-wh" class="form-control">${this.warehouse_options(this.bt_src_wh || '')}</select>
        </div>
        <div>
          <label>Target Warehouse</label>
          <select id="bt-tgt-wh" class="form-control">${this.warehouse_options(this.bt_tgt_wh || '')}</select>
        </div>
      </div>
      <div style="margin-bottom:14px;">
        <input type="text" id="bt-scan-input" class="form-control" style="max-width:380px;" placeholder="Scan or enter item barcode to transfer...">
      </div>
      <div class="fr-table-wrap">
        <table class="fr-table">
          <thead><tr><th>Item</th><th>Available Qty</th><th>Transfer Qty</th><th>Adjust</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="4" class="text-center text-muted py-3">Scan items to transfer between bins</td></tr>'}</tbody>
        </table>
      </div>
      <div style="margin-top:14px;">
        <button type="button" class="btn btn-primary" id="bt-submit-btn">Transfer Stock</button>
      </div>
    `);

    body.find('#bt-src-wh').on('change', (e) => { this.bt_src_wh = $(e.currentTarget).val(); });
    body.find('#bt-tgt-wh').on('change', (e) => { this.bt_tgt_wh = $(e.currentTarget).val(); });
    body.find('.bt-inc').on('click', (e) => {
      const idx = $(e.currentTarget).data('idx');
      this.transfer_items[idx].qty += 1;
      this.render_bin_transfer(body);
    });
    body.find('.bt-dec').on('click', (e) => {
      const idx = $(e.currentTarget).data('idx');
      if (this.transfer_items[idx].qty <= 1) this.transfer_items.splice(idx, 1);
      else this.transfer_items[idx].qty -= 1;
      this.render_bin_transfer(body);
    });
    body.find('#bt-scan-input').on('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const code = $(e.currentTarget).val().trim();
      const src = body.find('#bt-src-wh').val();
      if (!code) return;
      $(e.currentTarget).val('');
      frappe.call({
        method: 'warehouse_barcode.warehouse_barcode.api.resolve_barcode',
        args: { barcode: code },
        callback: (r) => {
          const res = r.message;
          const item_code = res && res.type === 'Item' ? res.item_code : code;
          const item_name = res && res.item_name ? res.item_name : '';
          frappe.call({
            method: 'warehouse_barcode.warehouse_barcode.api.get_bin_stock',
            args: { warehouse: src, item_code: item_code },
            callback: (sr) => {
              const bin = (sr.message || [])[0];
              const avail = bin ? bin.actual_qty : 0;
              const existing = this.transfer_items.find(x => x.item_code === item_code);
              if (existing) {
                existing.qty += 1;
                existing.available_qty = avail;
              } else {
                this.transfer_items.push({ item_code, item_name, available_qty: avail, qty: 1 });
              }
              this.render_bin_transfer(body);
            }
          });
        }
      });
    });
    body.find('#bt-submit-btn').on('click', () => {
      const src = body.find('#bt-src-wh').val();
      const tgt = body.find('#bt-tgt-wh').val();
      if (!src || !tgt || src === tgt) {
        frappe.msgprint('Please select distinct Source and Target warehouses.');
        return;
      }
      if (!this.transfer_items.length) {
        frappe.msgprint('Please scan at least one item.');
        return;
      }
      frappe.call({
        method: 'warehouse_barcode.warehouse_barcode.api.create_bin_transfer',
        args: {
          source_warehouse: src,
          target_warehouse: tgt,
          items_json: JSON.stringify(this.transfer_items)
        },
        freeze: true,
        callback: (r) => {
          const se = r.message && r.message.stock_entry;
          frappe.show_alert({ message: `Bin Transfer ${se || ''} completed!`, indicator: 'green' });
          this.transfer_items = [];
          this.render_bin_transfer(body);
        }
      });
    });
  }

  render_stock_count(body) {
    const blind = !!this.blind_count;
    const rows = (this.count_items || []).map((it, idx) => {
      const sys_qty = it.actual_qty || 0;
      const cnt_qty = it.counted_qty || 0;
      const diff = cnt_qty - sys_qty;
      const var_cls = diff > 0 ? 'fr-variance-pos' : (diff < 0 ? 'fr-variance-neg' : '');
      const var_txt = diff > 0 ? `+${diff}` : `${diff}`;
      return `
        <tr>
          <td><strong>${frappe.utils.escape_html(it.item_code)}</strong><br><small class="text-muted">${frappe.utils.escape_html(it.item_name || '')}</small></td>
          ${blind ? '' : `<td>${sys_qty}</td>`}
          <td><strong>${cnt_qty}</strong></td>
          ${blind ? '' : `<td class="${var_cls}">${var_txt}</td>`}
          <td>
            <button type="button" class="fr-stepper-btn sc-dec" data-idx="${idx}">-</button>
            <button type="button" class="fr-stepper-btn sc-inc" data-idx="${idx}">+</button>
          </td>
        </tr>
      `;
    }).join('');

    body.html(`
      <div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:12px;margin-bottom:14px;">
        <div style="min-width:240px;">
          <label>Warehouse</label>
          <select id="sc-wh" class="form-control">${this.warehouse_options(this.sc_wh || '')}</select>
        </div>
        <button type="button" class="btn btn-default" id="sc-load-btn">Load Bin Items</button>
        <label style="display:flex;align-items:center;gap:6px;margin:0 0 6px 8px;cursor:pointer;">
          <input type="checkbox" id="sc-blind-toggle" ${blind ? 'checked' : ''}> Blind Count
        </label>
      </div>
      <div style="margin-bottom:14px;">
        <input type="text" id="sc-scan-input" class="form-control" style="max-width:380px;" placeholder="Scan item barcode to increment counted qty...">
      </div>
      <div class="fr-table-wrap">
        <table class="fr-table">
          <thead>
            <tr>
              <th>Item</th>
              ${blind ? '' : '<th>System Qty</th>'}
              <th>Counted Qty</th>
              ${blind ? '' : '<th>Variance</th>'}
              <th>Adjust</th>
            </tr>
          </thead>
          <tbody>${rows || `<tr><td colspan="${blind ? 3 : 5}" class="text-center text-muted py-3">Select a warehouse and click Load Bin Items</td></tr>`}</tbody>
        </table>
      </div>
      <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap;">
        <button type="button" class="btn btn-primary" id="sc-submit-btn">Submit Reconciliation</button>
        <button type="button" class="btn btn-default" id="sc-draft-btn">Save Draft for Approval</button>
      </div>
    `);

    body.find('#sc-wh').on('change', (e) => { this.sc_wh = $(e.currentTarget).val(); });
    body.find('#sc-blind-toggle').on('change', (e) => {
      this.blind_count = $(e.currentTarget).is(':checked');
      this.render_stock_count(body);
    });
    body.find('#sc-load-btn').on('click', () => {
      const wh = body.find('#sc-wh').val();
      if (!wh) return;
      this.sc_wh = wh;
      frappe.call({
        method: 'warehouse_barcode.warehouse_barcode.api.get_bin_stock',
        args: { warehouse: wh },
        callback: (r) => {
          this.count_items = (r.message || []).map(x => Object.assign({}, x, { counted_qty: 0 }));
          this.render_stock_count(body);
        }
      });
    });
    body.find('.sc-inc').on('click', (e) => {
      const idx = $(e.currentTarget).data('idx');
      this.count_items[idx].counted_qty = (this.count_items[idx].counted_qty || 0) + 1;
      this.render_stock_count(body);
    });
    body.find('.sc-dec').on('click', (e) => {
      const idx = $(e.currentTarget).data('idx');
      this.count_items[idx].counted_qty = Math.max(0, (this.count_items[idx].counted_qty || 0) - 1);
      this.render_stock_count(body);
    });
    body.find('#sc-scan-input').on('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const code = $(e.currentTarget).val().trim();
      if (!code) return;
      $(e.currentTarget).val('');
      frappe.call({
        method: 'warehouse_barcode.warehouse_barcode.api.resolve_barcode',
        args: { barcode: code },
        callback: (r) => {
          const res = r.message;
          const item_code = res && res.type === 'Item' ? res.item_code : code;
          const existing = this.count_items.find(x => x.item_code === item_code);
          if (existing) {
            existing.counted_qty = (existing.counted_qty || 0) + 1;
          } else {
            this.count_items.push({
              item_code,
              item_name: res && res.item_name ? res.item_name : '',
              actual_qty: 0,
              counted_qty: 1
            });
          }
          this.render_stock_count(body);
        }
      });
    });

    const submit_count = (submit_mode) => {
      const wh = body.find('#sc-wh').val();
      if (!wh || !this.count_items.length) {
        frappe.msgprint('Please load or scan items first.');
        return;
      }
      frappe.call({
        method: 'warehouse_barcode.warehouse_barcode.api.submit_stock_reconciliation',
        args: {
          warehouse: wh,
          items_json: JSON.stringify(this.count_items.map(x => ({ item_code: x.item_code, counted_qty: x.counted_qty || 0 }))),
          submit_mode: submit_mode
        },
        freeze: true,
        callback: (r) => {
          const sr = r.message && r.message.stock_reconciliation;
          frappe.show_alert({ message: `Stock Reconciliation ${sr || ''} (${submit_mode}) saved!`, indicator: 'green' });
        }
      });
    };
    body.find('#sc-submit-btn').on('click', () => submit_count('submit'));
    body.find('#sc-draft-btn').on('click', () => submit_count('draft'));
  }

  render_damage_scrap(body) {
    const rows = (this.damage_items || []).map((it, idx) => `
      <tr>
        <td><strong>${frappe.utils.escape_html(it.item_code)}</strong><br><small class="text-muted">${frappe.utils.escape_html(it.item_name || '')}</small></td>
        <td><strong>${it.qty}</strong></td>
        <td>
          <button type="button" class="fr-stepper-btn dmg-dec" data-idx="${idx}">-</button>
          <button type="button" class="fr-stepper-btn dmg-inc" data-idx="${idx}">+</button>
        </td>
      </tr>
    `).join('');

    body.html(`
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-bottom:14px;">
        <div>
          <label>Warehouse</label>
          <select id="dmg-wh" class="form-control">${this.warehouse_options(this.dmg_wh || '')}</select>
        </div>
        <div>
          <label>Reason</label>
          <input type="text" id="dmg-reason" class="form-control" placeholder="Damaged / Scrap" value="${frappe.utils.escape_html(this.dmg_reason || 'Damaged / Scrap')}">
        </div>
      </div>
      <div style="margin-bottom:14px;">
        <input type="text" id="dmg-scan-input" class="form-control" style="max-width:380px;" placeholder="Scan or enter damaged item barcode...">
      </div>
      <div class="fr-table-wrap">
        <table class="fr-table">
          <thead><tr><th>Item</th><th>Qty</th><th>Adjust</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="3" class="text-center text-muted py-3">Scan damaged/scrap items</td></tr>'}</tbody>
        </table>
      </div>
      <div style="margin-top:14px;">
        <button type="button" class="btn btn-danger" id="dmg-submit-btn">Submit Write-Off</button>
      </div>
    `);

    body.find('#dmg-wh').on('change', (e) => { this.dmg_wh = $(e.currentTarget).val(); });
    body.find('#dmg-reason').on('input', (e) => { this.dmg_reason = $(e.currentTarget).val(); });
    body.find('.dmg-inc').on('click', (e) => {
      const idx = $(e.currentTarget).data('idx');
      this.damage_items[idx].qty += 1;
      this.render_damage_scrap(body);
    });
    body.find('.dmg-dec').on('click', (e) => {
      const idx = $(e.currentTarget).data('idx');
      if (this.damage_items[idx].qty <= 1) this.damage_items.splice(idx, 1);
      else this.damage_items[idx].qty -= 1;
      this.render_damage_scrap(body);
    });
    body.find('#dmg-scan-input').on('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const code = $(e.currentTarget).val().trim();
      if (!code) return;
      $(e.currentTarget).val('');
      frappe.call({
        method: 'warehouse_barcode.warehouse_barcode.api.resolve_barcode',
        args: { barcode: code },
        callback: (r) => {
          const res = r.message;
          const item_code = res && res.type === 'Item' ? res.item_code : code;
          const item_name = res && res.item_name ? res.item_name : '';
          const existing = this.damage_items.find(x => x.item_code === item_code);
          if (existing) existing.qty += 1;
          else this.damage_items.push({ item_code, item_name, qty: 1 });
          this.render_damage_scrap(body);
        }
      });
    });
    body.find('#dmg-submit-btn').on('click', () => {
      const wh = body.find('#dmg-wh').val();
      const reason = body.find('#dmg-reason').val().trim() || 'Damaged / Scrap';
      if (!wh || !this.damage_items.length) {
        frappe.msgprint('Please select a warehouse and scan at least one item.');
        return;
      }
      frappe.call({
        method: 'warehouse_barcode.warehouse_barcode.api.create_damage_writeoff',
        args: {
          warehouse: wh,
          items_json: JSON.stringify(this.damage_items),
          reason: reason
        },
        freeze: true,
        callback: (r) => {
          const se = r.message && r.message.stock_entry;
          frappe.show_alert({ message: `Damage Write-Off ${se || ''} submitted!`, indicator: 'orange' });
          this.damage_items = [];
          this.render_damage_scrap(body);
        }
      });
    });
  }

  render_pending_approvals(body) { body.html('<div class="text-muted p-3">Loading pending approvals...</div>'); frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.get_draft_reconciliations', callback: (r) => { const list = r.message || []; if (!list.length) { body.html('<div class="text-muted p-3">No pending draft stock reconciliations.</div>'); return; } const rows = list.map((rec) => '<tr><td><a href="#" class="btn-view-rec" data-name="' + frappe.utils.escape_html(rec.name) + '"><strong>' + frappe.utils.escape_html(rec.name) + '</strong></a></td><td>' + frappe.utils.escape_html(rec.posting_date || '') + '</td><td>' + frappe.utils.escape_html(rec.purpose || '') + '</td><td>' + frappe.utils.escape_html(rec.set_warehouse || rec.warehouse || '') + '</td><td><button type="button" class="fr-btn-ghost btn-view-rec" data-name="' + frappe.utils.escape_html(rec.name) + '">&#128065;&#65039; View Details</button> <button type="button" class="fr-btn-primary btn-approve-rec" data-name="' + frappe.utils.escape_html(rec.name) + '">Approve &amp; Submit</button> <button type="button" class="btn btn-sm btn-danger btn-reject-rec" data-name="' + frappe.utils.escape_html(rec.name) + '">❌ Reject</button></td></tr>').join(''); body.html('<div class="mt-3"><table class="table table-bordered table-sm"><thead><tr><th>Name</th><th>Date</th><th>Purpose</th><th>Warehouse</th><th>Action</th></tr></thead><tbody>' + rows + '</tbody></table></div>'); body.find('.btn-view-rec').on('click', (e) => { e.preventDefault(); const sr_name = $(e.currentTarget).data('name'); frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.get_stock_reconciliation_details', args: { sr_name: sr_name }, freeze: true, callback: (res) => { const d = res.message || {}; const items = d.items || []; const item_rows = items.map((it) => { const sys_qty = Number(it.current_qty ?? it.system_qty ?? 0); const cnt_qty = Number(it.qty ?? it.counted_qty ?? 0); const diff = (it.qty_difference !== undefined && it.qty_difference !== null) ? Number(it.qty_difference) : (cnt_qty - sys_qty); return '<tr><td><strong>' + frappe.utils.escape_html(it.item_code || '') + '</strong>' + (it.item_name ? '<div class="text-muted small">' + frappe.utils.escape_html(it.item_name) + '</div>' : '') + '</td><td>' + frappe.utils.escape_html(it.warehouse || '') + '</td><td class="text-right">' + sys_qty + '</td><td class="text-right">' + cnt_qty + '</td><td class="text-right"><strong>' + (diff > 0 ? '+' : '') + diff + '</strong></td></tr>'; }).join(''); const html = '<div class="mb-3" style="display:flex;gap:16px;flex-wrap:wrap;"><div><strong>Posting Date/Time:</strong> ' + frappe.utils.escape_html((d.posting_date || '') + (d.posting_time ? ' ' + d.posting_time : '')) + '</div><div><strong>Warehouse:</strong> ' + frappe.utils.escape_html(d.set_warehouse || d.warehouse || '-') + '</div><div><strong>Handled By:</strong> ' + frappe.utils.escape_html(d.owner || d.modified_by || d.handled_by || '-') + '</div></div><div class="table-responsive"><table class="table table-bordered table-sm"><thead><tr><th>Item</th><th>Warehouse</th><th class="text-right">System Qty</th><th class="text-right">Counted Qty</th><th class="text-right">Variance</th></tr></thead><tbody>' + (item_rows || '<tr><td colspan="5" class="text-center text-muted">No items found.</td></tr>') + '</tbody></table></div>'; const dlg = new frappe.ui.Dialog({ title: 'Stock Reconciliation: ' + sr_name, size: 'large', fields: [{ fieldtype: 'HTML', fieldname: 'details_html', options: html }], primary_action_label: 'Approve & Submit', primary_action: () => { dlg.hide(); frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.approve_stock_reconciliation', args: { reconciliation_name: sr_name }, freeze: true, callback: () => { frappe.show_alert({ message: 'Approved & submitted ' + sr_name, indicator: 'green' }); this.render_pending_approvals(body); } }); }, secondary_action_label: '\u274c Reject', secondary_action: () => { dlg.hide(); frappe.prompt([{ fieldname: 'reason', label: 'Rejection Reason', fieldtype: 'Small Text', reqd: 1 }], (vals) => { frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.reject_stock_reconciliation', args: { sr_name: sr_name, reason: vals.reason }, freeze: true, callback: () => { frappe.show_alert({ message: 'Rejected ' + sr_name, indicator: 'orange' }); this.render_pending_approvals(body); } }); }, 'Reject Stock Reconciliation', 'Reject'); } }); dlg.show(); } }); }); body.find('.btn-approve-rec').on('click', (e) => { const name = $(e.currentTarget).data('name'); frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.approve_stock_reconciliation', args: { reconciliation_name: name }, freeze: true, callback: (res) => { frappe.show_alert({ message: 'Approved & submitted ' + name, indicator: 'green' }); this.render_pending_approvals(body); } }); }); body.find('.btn-reject-rec').on('click', (e) => { const sr_name = $(e.currentTarget).data('name'); frappe.prompt([{ fieldname: 'reason', label: 'Rejection Reason', fieldtype: 'Small Text', reqd: 1 }], (vals) => { frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.reject_stock_reconciliation', args: { sr_name: sr_name, reason: vals.reason }, freeze: true, callback: () => { frappe.show_alert({ message: 'Rejected ' + sr_name, indicator: 'orange' }); this.render_pending_approvals(body); } }); }, 'Reject Stock Reconciliation', 'Reject'); }); } }); } render_low_stock_alerts(body) { body.html('<div class="text-muted p-3">Loading low stock alerts...</div>'); frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.get_low_stock_alerts', callback: (r) => { const list = r.message || []; if (!list.length) { body.html('<div class="text-muted p-3">No low stock alerts.</div>'); return; } const rows = list.map((it) => '<tr><td><strong>' + frappe.utils.escape_html(it.item_code || '') + '</strong></td><td>' + frappe.utils.escape_html(it.item_name || '') + '</td><td>' + frappe.utils.escape_html(it.warehouse || '') + '</td><td>' + (it.actual_qty != null ? it.actual_qty : 0) + '</td><td>' + (it.reorder_level != null ? it.reorder_level : (it.warehouse_reorder_level != null ? it.warehouse_reorder_level : 0)) + '</td></tr>').join(''); body.html('<div class="mt-3"><table class="table table-bordered table-sm"><thead><tr><th>Item Code</th><th>Item Name</th><th>Warehouse</th><th>Actual Qty</th><th>Reorder Level</th></tr></thead><tbody>' + rows + '</tbody></table></div>'); } }); } show_sales_order_modal(sales_order) { frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.get_sales_order_details', args: { sales_order }, freeze: true, callback: (r) => { const data = r.message; if (!data || !data.sales_order) { frappe.msgprint('Sales Order not found'); return; } const so = data.sales_order; const items = data.items || []; const pick_lists = data.pick_lists || []; const delivery_notes = data.delivery_notes || []; const sales_invoices = data.sales_invoices || []; const esc = (v) => frappe.utils.escape_html(v == null ? '' : String(v)); const fmt = (v) => format_currency(v || 0); const items_html = items.map(it => `<tr><td><div style="display:flex;align-items:center;">${this.render_thumb(it.image)}<strong>${esc(it.item_code)}</strong></div></td><td>${esc(it.item_name)}</td><td>${esc(it.sku || '-')}</td><td>${it.qty || 0}</td><td>${it.picked_qty || 0}</td><td>${it.delivered_qty || 0}</td><td>${esc(it.warehouse || '-')}</td><td>${fmt(it.amount)}</td></tr>`).join(''); const pl_html = pick_lists.length ? pick_lists.map(pl => `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid #e2e8f0;"><div><strong>${esc(pl.name)}</strong> <span class="badge" style="margin-left:6px;">${pl.docstatus === 1 ? 'Submitted' : 'Draft'}</span></div><a class="btn btn-xs btn-primary" target="_blank" href="/printview?doctype=Pick%20List&name=${encodeURIComponent(pl.name)}&trigger_print=1&format=Wave%20Pick%20List">Print Wave Pick List</a></div>`).join('') : '<p class="text-muted">No Pick Lists linked.</p>'; const dn_html = delivery_notes.length ? delivery_notes.map(dn => `<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid #e2e8f0;gap:8px;flex-wrap:wrap;"><div><strong>${esc(dn.name)}</strong> <small style="color:#475569;">| Tracking: ${esc(dn.custom_tracking_id || '-')} | Mode: ${esc(dn.custom_delivery_mode || '-')} | Driver: ${esc(dn.custom_delivery_man || '-')} | Packed By: ${esc(dn.custom_packed_by || '-')}</small></div><div style="display:flex;gap:6px;"><a class="btn btn-xs btn-primary" target="_blank" href="/printview?doctype=Delivery%20Note&name=${encodeURIComponent(dn.name)}&trigger_print=1&format=Barcode%20Delivery%20Label">Print A5/A6 Slip</a>${(this.settings && this.settings.enable_whatsapp_share && dn.custom_tracking_id) ? `<a class="btn btn-xs btn-success" target="_blank" href="https://wa.me/?text=${encodeURIComponent('Order ' + so.name + ' Tracking ID: ' + dn.custom_tracking_id)}">📲 Share Tracking</a>` : ''}<button type="button" class="btn btn-xs btn-danger so-cancel-dn-btn" data-dn="${esc(dn.name)}">❌ Cancel Dispatch</button></div></div>`).join('') : '<p class="text-muted">No Delivery Notes linked.</p>'; let inv_html = ''; if (sales_invoices.length > 0) { inv_html = sales_invoices.map(inv => `<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid #e2e8f0;gap:8px;flex-wrap:wrap;"><div><strong>${esc(inv.name)}</strong> | Date: ${esc(inv.posting_date || '-')} | Total: ${fmt(inv.grand_total)} | Status: <strong>${esc(inv.status || '-')}</strong> | Outstanding: ${fmt(inv.outstanding_amount)}</div><div style="display:flex;gap:6px;"><a class="btn btn-xs btn-default" target="_blank" href="/desk/sales-invoice/${encodeURIComponent(inv.name)}">Open Invoice</a><a class="btn btn-xs btn-primary" target="_blank" href="/printview?doctype=Sales%20Invoice&name=${encodeURIComponent(inv.name)}&trigger_print=1">Print Invoice</a></div></div>`).join(''); } else if (delivery_notes.length > 0) { inv_html = `<button type="button" class="btn btn-sm btn-primary so-create-inv-btn" data-dn="${esc(delivery_notes[0].name)}">Create &amp; Print Sales Invoice</button>`; } else { inv_html = '<p class="text-muted">No Sales Invoices or Delivery Notes yet.</p>'; } const html = `<div style="font-size:13px;"><div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px;margin-bottom:14px;"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;"><div><strong style="font-size:15px;">${esc(so.customer_name || so.customer)}</strong></div><a class="btn btn-xs btn-default" target="_blank" href="/desk/sales-order/${encodeURIComponent(so.name)}">Open in ERPNext</a></div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;"><div><span class="text-muted">Order Date:</span> <strong>${esc(so.transaction_date || '-')}</strong></div><div><span class="text-muted">Delivery Date:</span> <strong>${esc(so.delivery_date || '-')}</strong></div><div><span class="text-muted">ERPNext Status:</span> <strong>${esc(so.status || '-')}</strong></div><div><span class="text-muted">Fulfillment:</span> <strong>${esc(so.fulfillment_status || '-')}</strong></div><div><span class="text-muted">% Picked:</span> <strong>${Math.round(so.per_picked || 0)}%</strong></div><div><span class="text-muted">% Delivered:</span> <strong>${Math.round(so.per_delivered || 0)}%</strong></div><div><span class="text-muted">% Billed:</span> <strong>${Math.round(so.per_billed || 0)}%</strong></div><div><span class="text-muted">Grand Total:</span> <strong>${fmt(so.grand_total)}</strong></div></div></div><h5 style="font-weight:700;margin:12px 0 6px;">Items</h5><div style="overflow-x:auto;margin-bottom:14px;"><table class="table table-bordered table-condensed" style="margin-bottom:0;"><thead><tr><th>Item Code</th><th>Item Name</th><th>SKU/Barcode</th><th>Qty</th><th>Picked</th><th>Delivered</th><th>Warehouse</th><th>Amount</th></tr></thead><tbody>${items_html || '<tr><td colspan="8" class="text-center text-muted">No items</td></tr>'}</tbody></table></div><h5 style="font-weight:700;margin:12px 0 6px;">Pick Lists</h5><div style="margin-bottom:14px;">${pl_html}</div><h5 style="font-weight:700;margin:12px 0 6px;">Delivery Notes</h5><div style="margin-bottom:14px;">${dn_html}</div><h5 style="font-weight:700;margin:12px 0 6px;">Sales Invoices (Billing)</h5><div>${inv_html}</div></div>`; const d = new frappe.ui.Dialog({ title: `Sales Order: ${sales_order}`, size: 'large', fields: [{ fieldtype: 'HTML', fieldname: 'so_html' }] }); d.fields_dict.so_html.$wrapper.html(html); d.fields_dict.so_html.$wrapper.find('.so-cancel-dn-btn').on('click', (ev) => { const dn_name = $(ev.currentTarget).attr('data-dn'); frappe.prompt([{ fieldname: 'reason', label: 'Cancellation Reason', fieldtype: 'Small Text', reqd: 1 }], (vals) => { frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.cancel_dispatch', args: { delivery_note_name: dn_name, reason: vals.reason }, freeze: true, callback: (res) => { if (!res.exc) { frappe.show_alert({ message: 'Dispatch cancelled: ' + dn_name, indicator: 'green' }); d.hide(); this.show_sales_order_modal(sales_order); } } }); }, 'Cancel Dispatch ' + dn_name, 'Cancel Dispatch'); }); d.fields_dict.so_html.$wrapper.find('.so-create-inv-btn').on('click', (ev) => { const dn_name = $(ev.currentTarget).attr('data-dn'); frappe.call({ method: 'warehouse_barcode.warehouse_barcode.api.create_and_get_invoice', args: { delivery_note_name: dn_name }, freeze: true, callback: (res) => { if (res.message) { window.open(`/printview?doctype=Sales%20Invoice&name=${encodeURIComponent(res.message)}&trigger_print=1`); d.hide(); this.show_sales_order_modal(sales_order); } } }); }); if (this.settings.enable_whatsapp_share) { d.$wrapper.find('.modal-footer').prepend($('<button class="btn btn-default btn-sm">📲 Share Tracking</button>').on('click', () => { const msg = 'Order ' + sales_order + ' Tracking: ' + (r.message && r.message.tracking_id ? r.message.tracking_id : ''); window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank'); })); } d.show();; } }); } render_bin_labels(body) {
    const render_list = (whs) => {
      const rows = (whs || []).map(wh => `
        <tr>
          <td><strong>${frappe.utils.escape_html(wh.name)}</strong></td>
          <td><span class="fr-badge" style="${this.get_zone_badge(wh.custom_zone || 'ZZZ')}">${frappe.utils.escape_html(wh.custom_zone || 'ZZZ')}</span></td>
          <td style="text-align:right;">
            <a class="btn btn-sm btn-primary" target="_blank" href="/printview?doctype=Warehouse&name=${encodeURIComponent(wh.name)}&trigger_print=1&format=Bin%20Barcode%20Label">Print A5/A6 Bin Label</a>
          </td>
        </tr>
      `).join('');
      body.html(`
        <div class="fr-table-wrap">
          <table class="fr-table">
            <thead><tr><th>Warehouse / Bin</th><th>Zone</th><th style="text-align:right;">Label</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="3" class="text-center text-muted py-3">No warehouses found</td></tr>'}</tbody>
          </table>
        </div>
      `);
    };
    if (this.warehouses && this.warehouses.length) render_list(this.warehouses);
    else this.preload_warehouses(render_list);
  }
}
