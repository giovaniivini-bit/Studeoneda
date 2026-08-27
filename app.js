/**
 * Oneda Studio - Analytical Product & Pricing Dashboard
 * Direct Live Google Sheets Database Sync + Chart.js & SheetJS
 */

// Google Sheet Configuration
const GOOGLE_SHEET_ID = '1LzVJZX4CyOxFRUqRqbfYcICpGeZEpq1Qun54QbCsEr8';
const GOOGLE_SHEET_CSV_URL = `https://docs.google.com/spreadsheets/d/${GOOGLE_SHEET_ID}/gviz/tq?tqx=out:csv`;

// State Management
let state = {
    allProducts: typeof PRODUCTS_DATA !== 'undefined' ? PRODUCTS_DATA : [],
    filteredProducts: [],
    currentView: 'cards', // 'cards' | 'ranking' | 'grouped-price' | 'table' | 'charts' | 'simulator' | 'comparator'
    selectedExactPrice: 'all',
    selectedTime: 'all',
    selectedTipo: 'all',
    gridColumns: 3, // 2 | 3 | 4
    rankingLayout: 'cards', // 'cards' (Fotos Grandes) | 'list'
    tablePage: 1,
    tablePageSize: 50,
    tableSortCol: 'qtde',
    tableSortDir: 'desc',
    rankingSort: 'qtde-desc',
    comparisonList: [],
    simMode: 'percent',
    lastSyncTime: null,
    charts: {
        scatter: null,
        priceDist: null,
        categories: null,
        topRevenue: null
    }
};

// Initialization
document.addEventListener('DOMContentLoaded', () => {
    if (state.allProducts && state.allProducts.length > 0) {
        initApp();
    }
    syncGoogleSheets(false);
});

function initApp() {
    state.filteredProducts = [...state.allProducts];
    populateTimeFilter();
    populateTipoFilter();
    populatePriceFilters();
    updateKPIs(state.filteredProducts);
    renderCards();
    renderRanking();
    renderGroupedByPrice();
    renderTable();
    initCharts();
    setupEventListeners();
    runSimulation();
}

function setupEventListeners() {
    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeProductModal();
    });

    const modal = document.getElementById('modal-product');
    if (modal) {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeProductModal();
        });
    }
}

// LIVE GOOGLE SHEETS SYNC ENGINE
async function syncGoogleSheets(isUserTriggered = false) {
    const syncBtn = document.getElementById('btn-sync-sheets');
    const syncIcon = document.getElementById('sync-icon');
    const statusBadge = document.getElementById('sheet-sync-status');

    if (syncIcon) syncIcon.classList.add('fa-spin');
    if (statusBadge) {
        statusBadge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping"></span><span>Buscando dados da planilha...</span>`;
    }

    try {
        const response = await fetch(GOOGLE_SHEET_CSV_URL);
        if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);
        
        const csvText = await response.text();
        const parsedProducts = parseGoogleSheetCSV(csvText);

        if (parsedProducts && parsedProducts.length > 0) {
            state.allProducts = parsedProducts;
            state.filteredProducts = [...state.allProducts];
            state.lastSyncTime = new Date();

            const timeStr = state.lastSyncTime.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
            if (statusBadge) {
                statusBadge.className = "text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1.5 shadow-sm";
                statusBadge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span><span>Planilha Conectada &bull; ${state.allProducts.length} itens (${timeStr})</span>`;
            }

            populateTimeFilter();
            populateTipoFilter();
            populatePriceFilters();
            applyFilters();

            if (isUserTriggered) {
                showToast(`Sincronização concluída com sucesso! ${state.allProducts.length} lotes carregados da planilha.`);
            }
        }
    } catch (err) {
        console.warn('Could not fetch live Google Sheet (possibly offline), using cached data:', err);
        if (statusBadge) {
            statusBadge.className = "text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 flex items-center gap-1.5";
            statusBadge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-slate-400"></span><span>Dados Locais Carregados (${state.allProducts.length} itens)</span>`;
        }
        if (isUserTriggered) {
            alert('Não foi possível conectar ao Google Sheets no momento. Usando os dados salvos locais.');
        }
    } finally {
        if (syncIcon) syncIcon.classList.remove('fa-spin');
    }
}

// CSV Parser for Google Sheets with updated column names
function parseGoogleSheetCSV(csvText) {
    const lines = [];
    let row = [];
    let inQuotes = false;
    let currStr = '';

    for (let i = 0; i < csvText.length; i++) {
        const char = csvText[i];
        const nextChar = csvText[i + 1];

        if (char === '"') {
            if (inQuotes && nextChar === '"') {
                currStr += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (char === ',' && !inQuotes) {
            row.push(currStr.trim());
            currStr = '';
        } else if ((char === '\r' || char === '\n') && !inQuotes) {
            if (char === '\r' && nextChar === '\n') i++;
            row.push(currStr.trim());
            if (row.some(cell => cell.length > 0)) lines.push(row);
            row = [];
            currStr = '';
        } else {
            currStr += char;
        }
    }
    if (currStr || row.length > 0) {
        row.push(currStr.trim());
        if (row.some(cell => cell.length > 0)) lines.push(row);
    }

    if (lines.length < 2) return [];

    const header = lines[0].map(h => h.toUpperCase().trim());
    
    // Find index by checking various header variations
    const idxTime = header.findIndex(h => h.includes('TIME'));
    const idxTipo = header.findIndex(h => h.includes('TIPO'));
    const idxCode = header.findIndex(h => h.includes('CODIGO') || h.includes('CÓDIGO'));
    const idxDesc = header.findIndex(h => h.includes('DESC') || h.includes('PRODUTO'));
    const idxQtde = header.findIndex(h => h.includes('QTDE') || h.includes('QUANT') || h.includes('QTD'));
    const idxPreco = header.findIndex(h => h.includes('CUSTO') || h.includes('PRECO') || h.includes('PREÇO'));
    const idxSenha = header.findIndex(h => h.includes('PDV') || h.includes('SENHA') || h.includes('VENDA') || h.includes('CLIENTE'));

    const products = [];
    let idCounter = 1;

    for (let i = 1; i < lines.length; i++) {
        const r = lines[i];
        if (!r || r.length <= (idxCode >= 0 ? idxCode : 2)) continue;

        const codeRaw = (idxCode >= 0 && r[idxCode]) ? r[idxCode].trim() : (r[2] ? r[2].trim() : '');
        if (!codeRaw) continue;

        const timeVal = (idxTime >= 0 && r[idxTime]) ? r[idxTime].trim() : 'T54 - KIDS';
        const tipoVal = (idxTipo >= 0 && r[idxTipo]) ? r[idxTipo].trim() : 'TOP';
        const descRaw = (idxDesc >= 0 && r[idxDesc]) ? r[idxDesc].trim() : 'PRODUTO';
        
        const qtdeStr = ((idxQtde >= 0 && r[idxQtde]) ? r[idxQtde] : '0').replace(/\./g, '').replace(',', '.');
        const qtde = parseInt(qtdeStr, 10) || 0;

        const precoStr = ((idxPreco >= 0 && r[idxPreco]) ? r[idxPreco] : '0').replace(/\./g, '').replace(',', '.');
        const preco = parseFloat(precoStr) || 0;

        const senhaStr = ((idxSenha >= 0 && r[idxSenha]) ? r[idxSenha] : '0').replace(/\./g, '').replace(',', '.');
        const senha = parseFloat(senhaStr) || 0;

        const baseCode = codeRaw.replace(/[A-Za-z]+$/, '').trim();

        // Categorize
        let category = tipoVal.toUpperCase() || 'TOP CURTO';
        const descUpper = descRaw.toUpperCase();
        if (descUpper.includes('SHORTS')) category = 'SHORTS';
        else if (descUpper.includes('CALÇA') || descUpper.includes('CALCA')) category = 'CALÇA';
        else if (descUpper.includes('KIT')) category = 'KIT';
        else if (descUpper.includes('MOLETOM')) category = 'TOP MOLETOM';
        else if (descUpper.includes('LONGO COM CAPUZ')) category = 'TOP LONGO COM CAPUZ';
        else if (descUpper.includes('LONGO')) category = 'TOP LONGO';
        else if (descUpper.includes('REGATA')) category = 'TOP REGATA';
        else if (descUpper.includes('MACHÃO') || descUpper.includes('MACHAO')) category = 'TOP MACHÃO COM CAPUZ';
        else if (descUpper.includes('POLIÉSTER') || descUpper.includes('POLIESTER')) category = 'TOP POLIÉSTER';

        let opCode = '';
        const opMatch = descRaw.match(/202[4-6]-[12]-[0-9]+/);
        if (opMatch) opCode = opMatch[0];

        const markup = preco > 0 && senha > 0 ? Number((senha / preco).toFixed(2)) : 0;
        const marginPct = senha > 0 ? Number((((senha - preco) / senha) * 100).toFixed(1)) : 0;
        const totalCusto = Number((qtde * preco).toFixed(2));
        const totalVenda = Number((qtde * senha).toFixed(2));
        const lucroTotal = totalVenda > 0 ? Number((totalVenda - totalCusto).toFixed(2)) : 0;

        // Image file lookup using IMAGE_MAP
        const codeUpper = codeRaw.toUpperCase();
        const baseUpper = baseCode.toUpperCase();
        const matchedImg = (typeof IMAGE_MAP !== 'undefined' && (IMAGE_MAP[codeUpper] || IMAGE_MAP[baseUpper]))
            ? (IMAGE_MAP[codeUpper] || IMAGE_MAP[baseUpper])
            : `${codeRaw}.jpg`;

        products.push({
            id: idCounter++,
            time: timeVal,
            tipo: tipoVal,
            code: codeRaw,
            baseCode: baseCode,
            desc: descRaw,
            category: category,
            opCode: opCode,
            qtde: qtde,
            preco: preco,
            senha: senha,
            markup: markup,
            marginPct: marginPct,
            totalCusto: totalCusto,
            totalVenda: totalVenda,
            lucroTotal: lucroTotal,
            image: `images/${matchedImg}`,
            hasImage: true
        });
    }

    return products;
}

function showToast(msg) {
    const toast = document.createElement('div');
    toast.className = 'fixed bottom-6 right-6 z-50 bg-emerald-600 text-white font-bold text-xs px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-2 transition-all transform duration-300';
    toast.innerHTML = `<i class="fa-solid fa-circle-check text-base"></i> <span>${msg}</span>`;
    document.body.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

// Populate TIME filter dynamically
function populateTimeFilter() {
    const select = document.getElementById('filter-time');
    const badge = document.getElementById('time-count-badge');
    if (!select) return;

    const times = Array.from(new Set(state.allProducts.map(p => p.time).filter(Boolean))).sort();
    if (badge) badge.textContent = `${times.length} time(s)`;

    let html = '<option value="all">TODOS OS TIMES (' + state.allProducts.length + ' lotes)</option>';
    times.forEach(t => {
        const count = state.allProducts.filter(p => p.time === t).length;
        html += `<option value="${t}">${t} (${count} itens)</option>`;
    });
    select.innerHTML = html;
    if (state.selectedTime) select.value = state.selectedTime;
}

// Populate TIPO (Coluna B) filter dynamically
function populateTipoFilter() {
    const select = document.getElementById('filter-tipo');
    const badge = document.getElementById('tipo-count-badge');
    if (!select) return;

    const tipos = Array.from(new Set(state.allProducts.map(p => p.tipo).filter(Boolean))).sort();
    if (badge) badge.textContent = `${tipos.length} tipo(s)`;

    let html = '<option value="all">TODOS OS TIPOS (TOP, BOTTON...)</option>';
    tipos.forEach(t => {
        const count = state.allProducts.filter(p => p.tipo === t).length;
        html += `<option value="${t}">${t} (${count} itens)</option>`;
    });
    select.innerHTML = html;
    if (state.selectedTipo) select.value = state.selectedTipo;
}

// Populate PDV (Cliente) filters dynamically
function populatePriceFilters() {
    const select = document.getElementById('filter-exact-price');
    const pillsContainer = document.getElementById('dynamic-price-pills');
    if (!select || !pillsContainer) return;

    const priceSet = new Set();
    state.allProducts.forEach(p => {
        if (p.senha > 0) priceSet.add(p.senha);
    });
    const sortedPrices = Array.from(priceSet).sort((a, b) => a - b);

    // Dropdown
    let selectHtml = '<option value="all">PDV (Cliente): Todos</option>';
    sortedPrices.forEach(pr => {
        selectHtml += `<option value="${pr}">PDV: ${formatCurrency(pr)}</option>`;
    });
    selectHtml += '<option value="no-price">Sem PDV Definido</option>';
    select.innerHTML = selectHtml;

    // Quick Pills
    let pillsHtml = '';
    sortedPrices.forEach(pr => {
        const prStr = pr.toString();
        pillsHtml += `<button onclick="setExactPricePill('${prStr}')" class="price-pill px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-800 text-emerald-300 hover:bg-slate-700 transition">${formatCurrency(pr)}</button>`;
    });
    pillsHtml += `<button onclick="setExactPricePill('no-price')" class="price-pill px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-800 text-amber-300 hover:bg-slate-700 transition">Sem PDV</button>`;
    pillsContainer.innerHTML = pillsHtml;
}

// View Switcher
function switchView(viewName) {
    state.currentView = viewName;

    document.querySelectorAll('.view-tab').forEach(tab => tab.classList.remove('active'));
    const activeTab = document.getElementById(`tab-${viewName}`);
    if (activeTab) activeTab.classList.add('active');

    document.querySelectorAll('.view-content').forEach(view => view.classList.add('hidden'));
    const activeView = document.getElementById(`view-${viewName}`);
    if (activeView) activeView.classList.remove('hidden');

    if (viewName === 'ranking') {
        renderRanking();
    } else if (viewName === 'grouped-price') {
        renderGroupedByPrice();
    } else if (viewName === 'charts') {
        setTimeout(updateCharts, 100);
    } else if (viewName === 'simulator') {
        runSimulation();
    } else if (viewName === 'comparator') {
        renderComparison();
    }
}

// Grid Layout Switcher
function setGridColumns(cols) {
    state.gridColumns = cols;
    
    [2, 3, 4].forEach(n => {
        const btn = document.getElementById(`btn-grid-${n}`);
        if (btn) {
            if (n === cols) {
                btn.className = 'px-2 py-1 rounded-lg text-xs font-semibold bg-indigo-600 text-white transition';
            } else {
                btn.className = 'px-2 py-1 rounded-lg text-xs font-semibold text-slate-300 hover:bg-slate-800 transition';
            }
        }
    });

    const grid = document.getElementById('cards-grid');
    if (grid) {
        grid.className = cols === 2 
            ? 'grid grid-cols-1 sm:grid-cols-2 gap-6'
            : cols === 4
            ? 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4'
            : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6';
    }
}

// Formatting Helpers
function formatCurrency(val) {
    if (val === undefined || val === null || isNaN(val) || val === 0) return 'R$ 0,00';
    return val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatNumber(val) {
    if (val === undefined || val === null || isNaN(val)) return '0';
    return val.toLocaleString('pt-BR');
}

function formatCompactMoney(val) {
    if (val >= 1000000) return `R$ ${(val / 1000000).toFixed(1).replace('.', ',')}M`;
    if (val >= 1000) return `R$ ${(val / 1000).toFixed(1).replace('.', ',')}K`;
    return formatCurrency(val);
}

// Filter Engine
function applyFilters() {
    const searchVal = document.getElementById('search-input').value.toLowerCase().trim();
    const timeVal = document.getElementById('filter-time') ? document.getElementById('filter-time').value : 'all';
    const tipoVal = document.getElementById('filter-tipo') ? document.getElementById('filter-tipo').value : 'all';
    const exactPriceVal = document.getElementById('filter-exact-price').value;
    const categoryVal = document.getElementById('filter-category').value;
    const marginVal = document.getElementById('filter-margin').value;
    const sortBy = document.getElementById('sort-by').value;

    state.selectedTime = timeVal;
    state.selectedTipo = tipoVal;

    const clearBtn = document.getElementById('clear-search');
    if (clearBtn) clearBtn.classList.toggle('hidden', searchVal === '');

    state.filteredProducts = state.allProducts.filter(p => {
        if (searchVal) {
            const matchesSearch = 
                p.code.toLowerCase().includes(searchVal) ||
                p.desc.toLowerCase().includes(searchVal) ||
                (p.time && p.time.toLowerCase().includes(searchVal)) ||
                (p.tipo && p.tipo.toLowerCase().includes(searchVal)) ||
                (p.opCode && p.opCode.toLowerCase().includes(searchVal)) ||
                p.preco.toString().includes(searchVal) ||
                p.senha.toString().includes(searchVal);
            if (!matchesSearch) return false;
        }

        // TIME filter
        if (timeVal !== 'all' && p.time !== timeVal) return false;

        // TIPO (Coluna B) filter
        if (tipoVal !== 'all' && p.tipo !== tipoVal) return false;

        // Exact PDV filter
        if (exactPriceVal !== 'all') {
            if (exactPriceVal === 'no-price' && p.senha > 0) return false;
            else if (exactPriceVal !== 'no-price' && Math.abs(p.senha - parseFloat(exactPriceVal)) > 0.01) return false;
        }

        // Subcategory filter
        if (categoryVal !== 'all') {
            if (categoryVal === 'KIT TOP' && !p.category.includes('KIT')) return false;
            else if (categoryVal !== 'KIT TOP' && p.category !== categoryVal) return false;
        }

        // Margin filter
        if (marginVal !== 'all') {
            if (marginVal === 'high' && p.marginPct < 60) return false;
            else if (marginVal === 'medium' && (p.marginPct < 40 || p.marginPct >= 60)) return false;
            else if (marginVal === 'low' && (p.marginPct >= 40 || p.marginPct <= 0)) return false;
        }

        return true;
    });

    sortProducts(sortBy);

    updateKPIs(state.filteredProducts);
    state.tablePage = 1;
    renderCards();
    renderRanking();
    renderGroupedByPrice();
    renderTable();
    if (state.currentView === 'charts') updateCharts();
    if (state.currentView === 'simulator') runSimulation();
}

function sortProducts(sortBy) {
    state.filteredProducts.sort((a, b) => {
        switch (sortBy) {
            case 'senha-desc': return b.senha - a.senha || b.qtde - a.qtde;
            case 'senha-asc': return a.senha - b.senha || b.qtde - a.qtde;
            case 'preco-desc': return b.preco - a.preco || b.qtde - a.qtde;
            case 'preco-asc': return a.preco - b.preco || b.qtde - a.qtde;
            case 'markup-desc': return b.markup - a.markup || b.qtde - a.qtde;
            case 'markup-asc': return a.markup - b.markup || b.qtde - a.qtde;
            case 'margin-desc': return b.marginPct - a.marginPct || b.qtde - a.qtde;
            case 'qtde-desc': return b.qtde - a.qtde;
            case 'qtde-asc': return a.qtde - b.qtde;
            case 'profit-desc': return b.lucroTotal - a.lucroTotal;
            case 'code-asc': return a.code.localeCompare(b.code);
            default: return b.qtde - a.qtde;
        }
    });
}

function clearSearch() {
    const input = document.getElementById('search-input');
    if (input) input.value = '';
    applyFilters();
}

function setExactPricePill(priceVal) {
    document.querySelectorAll('.price-pill').forEach(pill => pill.classList.remove('active', 'bg-emerald-600', 'text-white'));
    if (event && event.target) {
        event.target.classList.add('active', 'bg-emerald-600', 'text-white');
    }

    const select = document.getElementById('filter-exact-price');
    if (select) {
        select.value = priceVal;
        applyFilters();
    }
}

function resetFilters() {
    document.getElementById('search-input').value = '';
    if (document.getElementById('filter-time')) document.getElementById('filter-time').value = 'all';
    if (document.getElementById('filter-tipo')) document.getElementById('filter-tipo').value = 'all';
    document.getElementById('filter-exact-price').value = 'all';
    document.getElementById('filter-category').value = 'all';
    document.getElementById('filter-margin').value = 'all';
    document.getElementById('sort-by').value = 'qtde-desc';

    document.querySelectorAll('.price-pill').forEach(pill => pill.classList.remove('active', 'bg-emerald-600', 'text-white'));
    const allPill = document.querySelector('.price-pill');
    if (allPill) allPill.classList.add('active', 'bg-emerald-600', 'text-white');

    applyFilters();
}

// KPI Calculations with updated nomenclatures
function updateKPIs(products) {
    const totalItems = products.length;
    const uniqueSkus = new Set(products.map(p => p.code)).size;
    const totalQtde = products.reduce((sum, p) => sum + p.qtde, 0);
    const totalCost = products.reduce((sum, p) => sum + p.totalCusto, 0);
    const totalRevenue = products.reduce((sum, p) => sum + p.totalVenda, 0);
    const totalProfit = totalRevenue - totalCost;

    const itemsWithPrice = products.filter(p => p.preco > 0);
    const avgCost = itemsWithPrice.length > 0 
        ? itemsWithPrice.reduce((sum, p) => sum + p.preco, 0) / itemsWithPrice.length 
        : 0;

    const itemsWithSenha = products.filter(p => p.senha > 0);
    const avgPrice = itemsWithSenha.length > 0 
        ? itemsWithSenha.reduce((sum, p) => sum + p.senha, 0) / itemsWithSenha.length 
        : 0;

    const avgMarkup = avgCost > 0 && avgPrice > 0 ? (avgPrice / avgCost) : 0;
    const avgMargin = avgPrice > 0 ? (((avgPrice - avgCost) / avgPrice) * 100) : 0;

    document.getElementById('kpi-total-items').textContent = formatNumber(totalItems);
    document.getElementById('kpi-unique-skus').textContent = formatNumber(uniqueSkus);
    document.getElementById('kpi-total-qtde').textContent = formatNumber(totalQtde);
    document.getElementById('kpi-avg-cost').textContent = formatCurrency(avgCost);
    document.getElementById('kpi-avg-price').textContent = formatCurrency(avgPrice);
    document.getElementById('kpi-avg-markup').textContent = avgMarkup > 0 ? `${avgMarkup.toFixed(2)}x` : '-';
    document.getElementById('kpi-avg-margin').textContent = avgMargin > 0 ? `${avgMargin.toFixed(1)}%` : '-';
    document.getElementById('kpi-total-cost').textContent = formatCompactMoney(totalCost);
    document.getElementById('kpi-total-revenue').textContent = formatCompactMoney(totalRevenue);
    document.getElementById('kpi-total-profit').textContent = formatCompactMoney(totalProfit);

    document.getElementById('filtered-count').textContent = formatNumber(totalItems);
    document.getElementById('filtered-qtde').textContent = formatNumber(totalQtde);
}

// RENDER VIEW 1: PRODUCT CARDS
function renderCards() {
    const container = document.getElementById('cards-grid');
    const emptyState = document.getElementById('cards-empty');
    if (!container) return;

    if (state.filteredProducts.length === 0) {
        container.innerHTML = '';
        if (emptyState) emptyState.classList.remove('hidden');
        return;
    }
    if (emptyState) emptyState.classList.add('hidden');

    let html = '';
    state.filteredProducts.forEach(p => {
        html += generateProductCardHtml(p);
    });

    container.innerHTML = html;
}

function generateProductCardHtml(p) {
    const isCompared = state.comparisonList.some(item => item.id === p.id);
    const marginBadgeClass = p.senha <= 0 ? 'badge-no-price' : p.marginPct >= 60 ? 'badge-margin-high' : p.marginPct >= 40 ? 'badge-margin-mid' : 'badge-margin-low';
    
    return `
        <div class="glass-card rounded-2xl overflow-hidden flex flex-col justify-between group relative border border-slate-800/90 shadow-lg hover:shadow-2xl transition-all">
            <div class="img-container aspect-[4/5] bg-[#0c1222] p-3 flex items-center justify-center relative cursor-pointer border-b border-slate-800" onclick="openProductModal(${p.id})">
                <img src="${p.image}" alt="${p.code}" loading="lazy" class="w-full h-full object-contain filter drop-shadow-md group-hover:scale-105 transition-transform duration-300" onerror="this.onerror=null; this.src='images/' + encodeURIComponent('${p.baseCode}') + '.jpg';">

                <div class="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
                    <span class="px-2.5 py-1 rounded-lg text-[10px] font-extrabold tracking-wider uppercase backdrop-blur-md bg-black/75 text-cyan-300 border border-cyan-500/30 shadow">
                        ${p.time ? `<strong class="text-white mr-1">${p.time}</strong> &bull; ` : ''}${p.tipo || p.category}
                    </span>
                    ${p.senha > 0 ? `
                        <span class="px-2.5 py-1 rounded-lg text-[11px] font-bold font-mono ${marginBadgeClass} backdrop-blur-md shadow">
                            ${p.marginPct}% margem
                        </span>
                    ` : `
                        <span class="px-2.5 py-1 rounded-lg text-[10px] font-semibold bg-amber-500/30 text-amber-300 border border-amber-500/40 backdrop-blur-md">
                            Sem PDV
                        </span>
                    `}
                </div>

                <div class="absolute bottom-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity">
                    <span class="px-2.5 py-1 rounded-lg bg-black/80 backdrop-blur-md text-white text-[11px] font-medium flex items-center gap-1">
                        <i class="fa-solid fa-magnifying-glass-plus"></i> Ver Ficha
                    </span>
                </div>
            </div>

            <div class="p-4 flex-1 flex flex-col justify-between space-y-3.5 bg-slate-950/40">
                <div>
                    <div class="flex items-center justify-between gap-1 mb-1.5">
                        <span class="font-mono text-sm font-extrabold text-indigo-300 hover:text-cyan-300 cursor-pointer" onclick="openProductModal(${p.id})">
                            ${p.code}
                        </span>
                        <span class="text-xs font-mono font-bold px-2.5 py-0.5 rounded-lg bg-slate-800 text-slate-200 border border-slate-700">
                            ${formatNumber(p.qtde)} peças
                        </span>
                    </div>
                    <h4 class="text-xs text-slate-300 font-medium line-clamp-2 leading-relaxed" title="${p.desc}">
                        ${p.desc}
                    </h4>
                </div>

                <!-- Financial Matrix (Custo Oneda vs PDV Cliente) -->
                <div class="bg-slate-900/90 rounded-xl p-3 border border-slate-800 space-y-2 text-xs font-mono">
                    <div class="grid grid-cols-2 gap-2 pb-2 border-b border-slate-800">
                        <div>
                            <span class="text-[10px] text-slate-400 block uppercase">Custo Oneda:</span>
                            <span class="font-bold text-rose-300 text-sm">${formatCurrency(p.preco)}</span>
                        </div>
                        <div class="text-right">
                            <span class="text-[10px] text-slate-400 block uppercase">PDV (Cliente):</span>
                            <span class="font-extrabold text-emerald-400 text-sm">${p.senha > 0 ? formatCurrency(p.senha) : '<span class="text-slate-500 font-normal">A Definir</span>'}</span>
                        </div>
                    </div>
                    <div class="flex items-center justify-between text-slate-400 text-[11px] pt-0.5">
                        <span>Markup: <strong class="text-amber-300 text-xs">${p.markup > 0 ? `${p.markup}x` : '-'}</strong></span>
                        <span>PDV Total: <strong class="text-indigo-300">${formatCompactMoney(p.totalVenda > 0 ? p.totalVenda : p.totalCusto)}</strong></span>
                    </div>
                </div>

                <div class="flex items-center gap-2 pt-1">
                    <button onclick="toggleCompare(${p.id})" class="flex-1 py-2 px-3 rounded-xl text-xs font-semibold border transition flex items-center justify-center gap-1.5 ${isCompared ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' : 'bg-slate-800/90 hover:bg-slate-800 text-slate-300 hover:text-white border-slate-700/80'}">
                        <i class="fa-solid ${isCompared ? 'fa-check' : 'fa-code-compare'}"></i>
                        <span>${isCompared ? 'No Comparador' : 'Comparar'}</span>
                    </button>
                    <button onclick="openProductModal(${p.id})" class="py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition flex items-center gap-1 shadow-md shadow-indigo-600/20" title="Ver ficha técnica completa">
                        <span>Detalhes</span>
                        <i class="fa-solid fa-arrow-right text-[10px]"></i>
                    </button>
                </div>
            </div>
        </div>
    `;
}

// Ranking Layout Switcher (Cards Grandes vs Lista)
function setRankingLayout(layout) {
    state.rankingLayout = layout;
    
    const btnCards = document.getElementById('btn-ranking-cards');
    const btnList = document.getElementById('btn-ranking-list');

    if (btnCards && btnList) {
        if (layout === 'cards') {
            btnCards.className = 'px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-500 text-slate-950 transition';
            btnList.className = 'px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-300 hover:bg-slate-800 transition';
        } else {
            btnCards.className = 'px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-300 hover:bg-slate-800 transition';
            btnList.className = 'px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-500 text-slate-950 transition';
        }
    }

    renderRanking();
}

// RENDER VIEW 2: RANKING POR PRODUTO (COM FOTOS GRANDES & SHOWCASE)
function renderRanking() {
    const podiumContainer = document.getElementById('ranking-podium');
    const listContainer = document.getElementById('ranking-list');
    const skuCountLabel = document.getElementById('ranking-sku-count');
    if (!listContainer) return;

    const skuMap = {};
    const globalTotalQtde = state.filteredProducts.reduce((sum, p) => sum + p.qtde, 0) || 1;

    state.filteredProducts.forEach(p => {
        const code = p.code;
        if (!skuMap[code]) {
            skuMap[code] = {
                code: code,
                baseCode: p.baseCode,
                desc: p.desc,
                category: p.category,
                time: p.time,
                tipo: p.tipo,
                image: p.image,
                hasImage: p.hasImage,
                totalQtde: 0,
                lotCount: 0,
                totalCusto: 0,
                totalVenda: 0,
                lots: []
            };
        }
        skuMap[code].totalQtde += p.qtde;
        skuMap[code].lotCount += 1;
        skuMap[code].totalCusto += p.totalCusto;
        skuMap[code].totalVenda += p.totalVenda;
        skuMap[code].lots.push(p);
    });

    const rankedList = Object.values(skuMap);
    if (skuCountLabel) skuCountLabel.textContent = `${rankedList.length} Modelos Únicos`;

    rankedList.forEach(item => {
        item.avgCost = item.totalQtde > 0 ? item.totalCusto / item.totalQtde : (item.lots[0] ? item.lots[0].preco : 0);
        item.avgSenha = item.totalQtde > 0 ? item.totalVenda / item.totalQtde : (item.lots[0] ? item.lots[0].senha : 0);
        item.avgMarkup = item.avgCost > 0 && item.avgSenha > 0 ? (item.avgSenha / item.avgCost) : 0;
        item.avgMargin = item.avgSenha > 0 ? (((item.avgSenha - item.avgCost) / item.avgSenha) * 100) : 0;
        item.sharePct = ((item.totalQtde / globalTotalQtde) * 100);
        item.totalLucro = item.totalVenda - item.totalCusto;
    });

    const rankingSortCriteria = document.getElementById('ranking-sort') ? document.getElementById('ranking-sort').value : 'qtde-desc';
    rankedList.sort((a, b) => {
        switch (rankingSortCriteria) {
            case 'qtde-desc': return b.totalQtde - a.totalQtde || b.totalVenda - a.totalVenda;
            case 'qtde-asc': return a.totalQtde - b.totalQtde || a.totalVenda - b.totalVenda;
            case 'revenue-desc': return b.totalVenda - a.totalVenda;
            case 'profit-desc': return b.totalLucro - a.totalLucro;
            case 'lots-desc': return b.lotCount - a.lotCount || b.totalQtde - a.totalQtde;
            case 'margin-desc': return b.avgMargin - a.avgMargin;
            default: return b.totalQtde - a.totalQtde;
        }
    });

    // 1. PODIUM TOP 3 (SHOWCASE COM FOTOS GIGANTES)
    if (podiumContainer) {
        if (rankingSortCriteria === 'qtde-desc' && rankedList.length >= 3) {
            podiumContainer.classList.remove('hidden');
            const top1 = rankedList[0];
            const top2 = rankedList[1];
            const top3 = rankedList[2];

            podiumContainer.innerHTML = `
                <!-- #2 LUGAR -->
                <div class="glass p-5 rounded-3xl border border-slate-400/40 relative overflow-hidden flex flex-col justify-between order-2 md:order-1 hover:border-slate-300 transition shadow-xl">
                    <div class="flex items-center justify-between mb-3">
                        <span class="px-3 py-1 rounded-full text-xs font-black bg-slate-300/20 text-slate-200 border border-slate-300/40 flex items-center gap-1.5">
                            🥈 #2 LUGAR GERAL
                        </span>
                        <span class="text-xs font-mono text-cyan-400 font-extrabold">${top2.sharePct.toFixed(1)}% do total</span>
                    </div>
                    
                    <!-- FOTO GIGANTE #2 -->
                    <div class="w-full aspect-[4/5] bg-[#0c1222] rounded-2xl overflow-hidden p-3 border border-slate-700 relative group cursor-pointer" onclick="openProductModal(${top2.lots[0].id})">
                        <img src="${top2.image}" alt="${top2.code}" class="w-full h-full object-contain filter drop-shadow-lg group-hover:scale-105 transition-transform duration-300" onerror="this.onerror=null; this.src='images/' + encodeURIComponent('${top2.baseCode}') + '.jpg';">
                        <span class="absolute bottom-2 right-2 px-2 py-1 rounded bg-black/70 text-white text-[10px] font-medium backdrop-blur-md opacity-0 group-hover:opacity-100 transition-opacity">
                            <i class="fa-solid fa-magnifying-glass-plus"></i> Ficha Completa
                        </span>
                    </div>

                    <div class="mt-4 space-y-2">
                        <div class="flex items-center justify-between">
                            <span class="text-[11px] uppercase font-bold text-slate-400">${top2.time ? `${top2.time} &bull; ` : ''}${top2.tipo || top2.category}</span>
                            <span class="text-xs font-mono text-slate-400 font-bold">${top2.lotCount} lotes</span>
                        </div>
                        <h3 class="font-mono text-lg font-black text-white hover:text-cyan-300 cursor-pointer" onclick="openProductModal(${top2.lots[0].id})">${top2.code}</h3>
                        <p class="text-xs text-slate-400 line-clamp-1">${top2.desc}</p>
                        
                        <div class="bg-slate-900/90 rounded-xl p-3 border border-slate-800 space-y-1.5 font-mono text-xs mt-2">
                            <div class="flex justify-between">
                                <span class="text-slate-400">Volume Total:</span>
                                <strong class="text-white text-sm">${formatNumber(top2.totalQtde)} pçs</strong>
                            </div>
                            <div class="flex justify-between">
                                <span class="text-slate-400">Custo Oneda:</span>
                                <span class="text-rose-300 font-bold">${formatCurrency(top2.avgCost)}</span>
                            </div>
                            <div class="flex justify-between">
                                <span class="text-slate-400">PDV (Cliente):</span>
                                <span class="text-emerald-400 font-black">${top2.avgSenha > 0 ? formatCurrency(top2.avgSenha) : 'A Definir'}</span>
                            </div>
                            <div class="flex justify-between pt-1 border-t border-slate-800">
                                <span class="text-slate-400">PDV Total:</span>
                                <span class="text-indigo-300 font-black">${formatCompactMoney(top2.totalVenda)}</span>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- #1 CAMPEÃO GERAL (DESTAQUE MÁXIMO DOURADO) -->
                <div class="glass p-6 rounded-3xl border-2 border-amber-400/80 relative overflow-hidden flex flex-col justify-between order-1 md:order-2 bg-gradient-to-b from-amber-500/15 via-slate-900/90 to-amber-950/20 shadow-2xl shadow-amber-500/20 transform md:-translate-y-2">
                    <div class="flex items-center justify-between mb-3">
                        <span class="px-3.5 py-1.5 rounded-full text-xs font-black bg-amber-400 text-slate-950 shadow-lg shadow-amber-400/40 flex items-center gap-1.5">
                            🥇 #1 CAMPEÃO DE VENDAS
                        </span>
                        <span class="text-xs font-mono text-amber-300 font-black">${top1.sharePct.toFixed(1)}% do total</span>
                    </div>

                    <!-- FOTO GIGANTE #1 -->
                    <div class="w-full aspect-[4/5] bg-[#080d1a] rounded-2xl overflow-hidden p-3 border-2 border-amber-400/50 relative group cursor-pointer shadow-inner" onclick="openProductModal(${top1.lots[0].id})">
                        <img src="${top1.image}" alt="${top1.code}" class="w-full h-full object-contain filter drop-shadow-xl group-hover:scale-105 transition-transform duration-300" onerror="this.onerror=null; this.src='images/' + encodeURIComponent('${top1.baseCode}') + '.jpg';">
                        <span class="absolute bottom-2 right-2 px-2 py-1 rounded bg-black/80 text-amber-300 text-[10px] font-bold backdrop-blur-md opacity-0 group-hover:opacity-100 transition-opacity">
                            <i class="fa-solid fa-magnifying-glass-plus"></i> Ficha Completa
                        </span>
                    </div>

                    <div class="mt-4 space-y-2">
                        <div class="flex items-center justify-between">
                            <span class="text-[11px] uppercase font-bold text-amber-300">${top1.time ? `${top1.time} &bull; ` : ''}${top1.tipo || top1.category}</span>
                            <span class="text-xs font-mono text-amber-200 font-bold">${top1.lotCount} lotes</span>
                        </div>
                        <h3 class="font-mono text-xl font-black text-white hover:text-amber-300 cursor-pointer" onclick="openProductModal(${top1.lots[0].id})">${top1.code}</h3>
                        <p class="text-xs text-slate-300 line-clamp-1">${top1.desc}</p>
                        
                        <div class="bg-slate-900/95 rounded-xl p-3.5 border border-amber-400/40 space-y-1.5 font-mono text-xs mt-2">
                            <div class="flex justify-between">
                                <span class="text-slate-300 font-bold">Volume Total:</span>
                                <strong class="text-amber-300 text-base font-black">${formatNumber(top1.totalQtde)} pçs</strong>
                            </div>
                            <div class="flex justify-between">
                                <span class="text-slate-400">Custo Oneda:</span>
                                <span class="text-rose-300 font-bold">${formatCurrency(top1.avgCost)}</span>
                            </div>
                            <div class="flex justify-between">
                                <span class="text-slate-400">PDV (Cliente):</span>
                                <span class="text-emerald-400 font-black">${top1.avgSenha > 0 ? formatCurrency(top1.avgSenha) : 'A Definir'}</span>
                            </div>
                            <div class="flex justify-between pt-1 border-t border-slate-800">
                                <span class="text-slate-300 font-bold">PDV Total / Fat.:</span>
                                <span class="text-emerald-400 text-sm font-black">${formatCompactMoney(top1.totalVenda)}</span>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- #3 LUGAR -->
                <div class="glass p-5 rounded-3xl border border-amber-700/50 relative overflow-hidden flex flex-col justify-between order-3 hover:border-amber-600 transition shadow-xl">
                    <div class="flex items-center justify-between mb-3">
                        <span class="px-3 py-1 rounded-full text-xs font-black bg-amber-800/30 text-amber-400 border border-amber-700/40 flex items-center gap-1.5">
                            🥉 #3 LUGAR GERAL
                        </span>
                        <span class="text-xs font-mono text-cyan-400 font-extrabold">${top3.sharePct.toFixed(1)}% do total</span>
                    </div>

                    <!-- FOTO GIGANTE #3 -->
                    <div class="w-full aspect-[4/5] bg-[#0c1222] rounded-2xl overflow-hidden p-3 border border-slate-700 relative group cursor-pointer" onclick="openProductModal(${top3.lots[0].id})">
                        <img src="${top3.image}" alt="${top3.code}" class="w-full h-full object-contain filter drop-shadow-lg group-hover:scale-105 transition-transform duration-300" onerror="this.onerror=null; this.src='images/' + encodeURIComponent('${top3.baseCode}') + '.jpg';">
                        <span class="absolute bottom-2 right-2 px-2 py-1 rounded bg-black/70 text-white text-[10px] font-medium backdrop-blur-md opacity-0 group-hover:opacity-100 transition-opacity">
                            <i class="fa-solid fa-magnifying-glass-plus"></i> Ficha Completa
                        </span>
                    </div>

                    <div class="mt-4 space-y-2">
                        <div class="flex items-center justify-between">
                            <span class="text-[11px] uppercase font-bold text-slate-400">${top3.time ? `${top3.time} &bull; ` : ''}${top3.tipo || top3.category}</span>
                            <span class="text-xs font-mono text-slate-400 font-bold">${top3.lotCount} lotes</span>
                        </div>
                        <h3 class="font-mono text-lg font-black text-white hover:text-cyan-300 cursor-pointer" onclick="openProductModal(${top3.lots[0].id})">${top3.code}</h3>
                        <p class="text-xs text-slate-400 line-clamp-1">${top3.desc}</p>
                        
                        <div class="bg-slate-900/90 rounded-xl p-3 border border-slate-800 space-y-1.5 font-mono text-xs mt-2">
                            <div class="flex justify-between">
                                <span class="text-slate-400">Volume Total:</span>
                                <strong class="text-white text-sm">${formatNumber(top3.totalQtde)} pçs</strong>
                            </div>
                            <div class="flex justify-between">
                                <span class="text-slate-400">Custo Oneda:</span>
                                <span class="text-rose-300 font-bold">${formatCurrency(top3.avgCost)}</span>
                            </div>
                            <div class="flex justify-between">
                                <span class="text-slate-400">PDV (Cliente):</span>
                                <span class="text-emerald-400 font-black">${top3.avgSenha > 0 ? formatCurrency(top3.avgSenha) : 'A Definir'}</span>
                            </div>
                            <div class="flex justify-between pt-1 border-t border-slate-800">
                                <span class="text-slate-400">PDV Total:</span>
                                <span class="text-indigo-300 font-black">${formatCompactMoney(top3.totalVenda)}</span>
                            </div>
                        </div>
                    </div>
                </div>
            `;
        } else {
            podiumContainer.classList.add('hidden');
        }
    }

    // 2. LISTAGEM DO RANKING (MODO CARDS GRANDES OU LISTA COM FOTO GRANDE)
    let listHtml = '';
    
    if (state.rankingLayout === 'cards') {
        // GRID DE CARDS COM FOTOS GRANDES (3 POR LINHA)
        listHtml += `<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">`;
        
        rankedList.forEach((item, index) => {
            const rankPosition = index + 1;
            const medal = rankPosition === 1 ? '🥇 #1' : rankPosition === 2 ? '🥈 #2' : rankPosition === 3 ? '🥉 #3' : `#${rankPosition}`;
            const medalBadge = rankPosition <= 3 ? 'bg-amber-400 text-slate-950 font-black' : rankPosition <= 10 ? 'bg-indigo-600 text-white font-bold' : 'bg-slate-800 text-slate-300 font-semibold';

            listHtml += `
                <div class="glass-card rounded-2xl overflow-hidden flex flex-col justify-between group relative border border-slate-800/90 shadow-xl hover:border-amber-400/50 transition-all">
                    <!-- FOTO GRANDE -->
                    <div class="aspect-[4/5] bg-[#0c1222] p-4 flex items-center justify-center relative cursor-pointer border-b border-slate-800" onclick="openProductModal(${item.lots[0].id})">
                        <img src="${item.image}" alt="${item.code}" loading="lazy" class="w-full h-full object-contain filter drop-shadow-md group-hover:scale-105 transition-transform duration-300" onerror="this.onerror=null; this.src='images/' + encodeURIComponent('${item.baseCode}') + '.jpg';">

                        <!-- Badge de Posição no Ranking (GRANDE) -->
                        <div class="absolute top-3 left-3 flex items-center gap-2 pointer-events-none">
                            <span class="px-3 py-1 rounded-xl text-xs font-mono ${medalBadge} shadow-lg backdrop-blur-md">
                                ${medal}
                            </span>
                            <span class="px-2 py-1 rounded-lg text-[10px] font-bold bg-black/75 text-cyan-300 border border-cyan-500/30 backdrop-blur-md uppercase">
                                ${item.time ? `${item.time} &bull; ` : ''}${item.tipo || item.category}
                            </span>
                        </div>

                        <div class="absolute top-3 right-3 pointer-events-none">
                            <span class="px-2 py-1 rounded-lg text-[10px] font-mono font-bold bg-slate-900/90 text-cyan-400 border border-slate-700">
                                ${item.sharePct.toFixed(1)}% volume
                            </span>
                        </div>

                        <div class="absolute bottom-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity">
                            <span class="px-2.5 py-1 rounded-lg bg-black/80 backdrop-blur-md text-white text-[11px] font-medium flex items-center gap-1">
                                <i class="fa-solid fa-magnifying-glass-plus"></i> Ver Ficha
                            </span>
                        </div>
                    </div>

                    <!-- Dados Analíticos -->
                    <div class="p-4 flex-1 flex flex-col justify-between space-y-3 bg-slate-950/50">
                        <div>
                            <div class="flex items-center justify-between gap-1 mb-1">
                                <span class="font-mono text-base font-black text-white hover:text-amber-300 cursor-pointer" onclick="openProductModal(${item.lots[0].id})">
                                    ${item.code}
                                </span>
                                <span class="text-xs font-mono font-black px-2.5 py-0.5 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/40">
                                    ${formatNumber(item.totalQtde)} pçs
                                </span>
                            </div>
                            <p class="text-xs text-slate-400 line-clamp-2" title="${item.desc}">${item.desc}</p>
                            <span class="text-[10px] text-slate-500 font-mono block mt-1">Composto por ${item.lotCount} lotes/pedidos</span>
                        </div>

                        <!-- Barra de Participação -->
                        <div class="space-y-1">
                            <div class="w-full bg-slate-800 rounded-full h-2 overflow-hidden border border-slate-700/50">
                                <div class="bg-gradient-to-r from-amber-500 via-indigo-500 to-cyan-400 h-2 rounded-full" style="width: ${Math.min(item.sharePct * 4, 100)}%"></div>
                            </div>
                        </div>

                        <!-- Matriz Financeira -->
                        <div class="bg-slate-900/90 rounded-xl p-3 border border-slate-800 space-y-2 text-xs font-mono">
                            <div class="grid grid-cols-2 gap-2 pb-2 border-b border-slate-800">
                                <div>
                                    <span class="text-[10px] text-slate-400 block uppercase">Custo Oneda:</span>
                                    <span class="font-bold text-rose-300 text-sm">${formatCurrency(item.avgCost)}</span>
                                </div>
                                <div class="text-right">
                                    <span class="text-[10px] text-slate-400 block uppercase">PDV (Cliente):</span>
                                    <span class="font-black text-emerald-400 text-sm">${item.avgSenha > 0 ? formatCurrency(item.avgSenha) : 'A Definir'}</span>
                                </div>
                            </div>
                            <div class="flex items-center justify-between text-slate-400 text-[11px] pt-0.5">
                                <span>Markup: <strong class="text-amber-300">${item.avgMarkup > 0 ? `${item.avgMarkup.toFixed(2)}x` : '-'}</strong></span>
                                <span>PDV Total: <strong class="text-indigo-300">${formatCompactMoney(item.totalVenda)}</strong></span>
                            </div>
                        </div>

                        <button onclick="openProductModal(${item.lots[0].id})" class="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition flex items-center justify-center gap-1.5 shadow">
                            <i class="fa-solid fa-eye"></i>
                            <span>Ver Detalhes do Produto</span>
                        </button>
                    </div>
                </div>
            `;
        });
        
        listHtml += `</div>`;
    } else {
        // MODO LISTA EXPANDIDA COM FOTOS GRANDES
        listHtml += `<div class="space-y-4">`;
        
        rankedList.forEach((item, index) => {
            const rankPosition = index + 1;
            const medal = rankPosition === 1 ? '🥇' : rankPosition === 2 ? '🥈' : rankPosition === 3 ? '🥉' : `#${rankPosition}`;
            const rankColor = rankPosition === 1 ? 'text-amber-300 bg-amber-500/20 border-amber-500/40' : rankPosition === 2 ? 'text-slate-200 bg-slate-400/20 border-slate-400/30' : rankPosition === 3 ? 'text-amber-500 bg-amber-700/20 border-amber-700/30' : 'text-slate-400 bg-slate-800 border-slate-700';

            listHtml += `
                <div class="glass-card p-4 rounded-2xl border border-slate-800/90 flex flex-col md:flex-row md:items-center justify-between gap-5 hover:border-amber-400/50 transition shadow-lg">
                    <div class="flex items-center gap-4 flex-1 min-w-[320px]">
                        <div class="w-12 h-12 rounded-2xl flex items-center justify-center font-mono font-black text-base border ${rankColor} flex-shrink-0">
                            ${medal}
                        </div>

                        <!-- FOTO BEM MAIOR NA LISTA (w-32 h-40) -->
                        <div class="w-32 h-40 md:w-36 md:h-44 bg-[#0c1222] rounded-2xl overflow-hidden p-2 flex-shrink-0 border border-slate-700 cursor-pointer shadow-md" onclick="openProductModal(${item.lots[0].id})">
                            <img src="${item.image}" alt="${item.code}" class="w-full h-full object-contain" onerror="this.onerror=null; this.src='images/' + encodeURIComponent('${item.baseCode}') + '.jpg';">
                        </div>

                        <div class="space-y-1">
                            <div class="flex items-center gap-2">
                                <span class="font-mono text-base font-black text-white hover:text-cyan-300 cursor-pointer" onclick="openProductModal(${item.lots[0].id})">
                                    ${item.code}
                                </span>
                                <span class="px-2.5 py-0.5 rounded-lg text-[10px] font-bold bg-indigo-500/20 text-indigo-300 uppercase">
                                    ${item.time ? `${item.time} &bull; ` : ''}${item.tipo || item.category}
                                </span>
                            </div>
                            <p class="text-xs text-slate-300 line-clamp-2">${item.desc}</p>
                            <div class="text-[11px] text-slate-400 font-mono">
                                Total de <strong class="text-white">${item.lotCount} lotes/pedidos</strong>
                            </div>
                        </div>
                    </div>

                    <div class="flex-1 max-w-xs space-y-1.5 font-mono">
                        <div class="flex justify-between text-xs">
                            <span class="text-slate-400 font-bold">Volume Total:</span>
                            <span class="font-black text-amber-300 text-base">${formatNumber(item.totalQtde)} pçs</span>
                        </div>
                        <div class="w-full bg-slate-800 rounded-full h-2.5 overflow-hidden border border-slate-700/50">
                            <div class="bg-gradient-to-r from-amber-500 via-indigo-500 to-cyan-400 h-2.5 rounded-full" style="width: ${Math.min(item.sharePct * 4, 100)}%"></div>
                        </div>
                        <div class="flex justify-between text-[11px] text-slate-400">
                            <span>Participação no volume:</span>
                            <strong class="text-cyan-300">${item.sharePct.toFixed(2)}%</strong>
                        </div>
                    </div>

                    <div class="flex flex-wrap items-center gap-4 text-xs font-mono bg-slate-900/90 px-4 py-3 rounded-2xl border border-slate-800">
                        <div>
                            <span class="text-[10px] text-slate-400 block uppercase">Custo Oneda:</span>
                            <span class="font-bold text-rose-300">${formatCurrency(item.avgCost)}</span>
                        </div>
                        <div class="border-l border-slate-800 pl-3">
                            <span class="text-[10px] text-slate-400 block uppercase">PDV (Cliente):</span>
                            <span class="font-extrabold text-emerald-400">${item.avgSenha > 0 ? formatCurrency(item.avgSenha) : 'A Definir'}</span>
                        </div>
                        <div class="border-l border-slate-800 pl-3">
                            <span class="text-[10px] text-slate-400 block uppercase">Markup / Margem:</span>
                            <span class="font-bold text-amber-300">${item.avgMarkup > 0 ? `${item.avgMarkup.toFixed(2)}x` : '-'} (${item.avgMargin.toFixed(1)}%)</span>
                        </div>
                        <div class="border-l border-slate-800 pl-3">
                            <span class="text-[10px] text-slate-400 block uppercase">PDV Total:</span>
                            <span class="font-black text-indigo-300">${formatCompactMoney(item.totalVenda)}</span>
                        </div>
                        <button onclick="openProductModal(${item.lots[0].id})" class="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white transition shadow" title="Ver ficha técnica">
                            <i class="fa-solid fa-arrow-up-right-from-square"></i>
                        </button>
                    </div>
                </div>
            `;
        });
        
        listHtml += `</div>`;
    }

    listContainer.innerHTML = listHtml;
}

// PRINT RANKING REPORT (TOP 10, TOP 20, TODOS)
function printRanking(limit) {
    switchView('ranking');
    
    const skuMap = {};
    const globalTotalQtde = state.filteredProducts.reduce((sum, p) => sum + p.qtde, 0) || 1;

    state.filteredProducts.forEach(p => {
        const code = p.code;
        if (!skuMap[code]) {
            skuMap[code] = {
                code: code,
                baseCode: p.baseCode,
                desc: p.desc,
                category: p.category,
                time: p.time,
                tipo: p.tipo,
                image: p.image,
                totalQtde: 0,
                lotCount: 0,
                totalCusto: 0,
                totalVenda: 0,
                lots: []
            };
        }
        skuMap[code].totalQtde += p.qtde;
        skuMap[code].lotCount += 1;
        skuMap[code].totalCusto += p.totalCusto;
        skuMap[code].totalVenda += p.totalVenda;
        skuMap[code].lots.push(p);
    });

    let rankedList = Object.values(skuMap);
    rankedList.forEach(item => {
        item.avgCost = item.totalQtde > 0 ? item.totalCusto / item.totalQtde : (item.lots[0] ? item.lots[0].preco : 0);
        item.avgSenha = item.totalQtde > 0 ? item.totalVenda / item.totalQtde : (item.lots[0] ? item.lots[0].senha : 0);
        item.avgMarkup = item.avgCost > 0 && item.avgSenha > 0 ? (item.avgSenha / item.avgCost) : 0;
        item.avgMargin = item.avgSenha > 0 ? (((item.avgSenha - item.avgCost) / item.avgSenha) * 100) : 0;
        item.sharePct = ((item.totalQtde / globalTotalQtde) * 100);
    });

    rankedList.sort((a, b) => b.totalQtde - a.totalQtde);

    if (limit !== 'all') {
        const numLimit = parseInt(limit, 10);
        rankedList = rankedList.slice(0, numLimit);
    }

    // Create a print container with clean layout & big images
    const printTitle = limit === 'all' ? 'Relatório Completo de Ranking de Produtos' : `Relatório dos TOP ${limit} Produtos Mais Vendidos`;
    const printDate = new Date().toLocaleDateString('pt-BR');

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
        window.print();
        return;
    }

    let printHtml = `
        <!DOCTYPE html>
        <html lang="pt-BR">
        <head>
            <meta charset="UTF-8">
            <title>${printTitle} - Oneda Studio</title>
            <style>
                @page { size: A4 portrait; margin: 12mm; }
                body { font-family: 'Segoe UI', Arial, sans-serif; color: #1e293b; margin: 0; padding: 0; background: #fff; }
                .header { border-bottom: 2px solid #6366f1; padding-bottom: 10px; margin-bottom: 15px; display: flex; justify-content: space-between; align-items: flex-end; }
                .header h1 { margin: 0; font-size: 20px; color: #1e1b4b; }
                .header p { margin: 3px 0 0 0; font-size: 11px; color: #64748b; }
                .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; }
                .card { border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px; page-break-inside: avoid; display: flex; flex-direction: column; justify-content: space-between; background: #f8fafc; }
                .card-top { display: flex; gap: 10px; }
                .img-box { width: 100px; height: 125px; border: 1px solid #e2e8f0; border-radius: 6px; background: #ffffff; padding: 4px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
                .img-box img { max-width: 100%; max-height: 100%; object-fit: contain; }
                .info { flex: 1; }
                .rank-badge { display: inline-block; background: #6366f1; color: #fff; font-size: 10px; font-weight: bold; padding: 2px 6px; border-radius: 4px; margin-bottom: 4px; }
                .sku { font-family: monospace; font-size: 13px; font-weight: bold; color: #0f172a; margin: 0 0 3px 0; }
                .desc { font-size: 10px; color: #475569; margin: 0 0 6px 0; line-height: 1.3; }
                .stats-table { width: 100%; border-collapse: collapse; font-size: 10px; margin-top: 6px; background: #fff; border-radius: 6px; border: 1px solid #e2e8f0; }
                .stats-table td { padding: 4px 6px; border-bottom: 1px solid #f1f5f9; }
                .stats-table td.val { font-weight: bold; text-align: right; font-family: monospace; }
            </style>
        </head>
        <body>
            <div class="header">
                <div>
                    <h1>ONEDA STUDIO &bull; ${printTitle}</h1>
                    <p>Total de Modelos: ${rankedList.length} &bull; Emissão: ${printDate}</p>
                </div>
                <div style="font-size: 11px; font-weight: bold; color: #6366f1;">
                    Volume Analisado: ${rankedList.reduce((s, p) => s + p.totalQtde, 0).toLocaleString('pt-BR')} peças
                </div>
            </div>

            <div class="grid">
    `;

    rankedList.forEach((item, idx) => {
        printHtml += `
            <div class="card">
                <div class="card-top">
                    <div class="img-box">
                        <img src="${item.image}" alt="${item.code}">
                    </div>
                    <div class="info">
                        <span class="rank-badge">#${idx + 1} &bull; ${item.time || ''} ${item.tipo || ''}</span>
                        <div class="sku">${item.code}</div>
                        <div class="desc">${item.desc}</div>
                        <div style="font-size: 10px; font-weight: bold; color: #0284c7;">
                            Volume: ${item.totalQtde.toLocaleString('pt-BR')} pçs (${item.sharePct.toFixed(1)}%)
                        </div>
                    </div>
                </div>

                <table class="stats-table">
                    <tr>
                        <td>Custo Oneda Médio:</td>
                        <td class="val" style="color: #e11d48;">R$ ${item.avgCost.toFixed(2).replace('.', ',')}</td>
                        <td>PDV (Cliente):</td>
                        <td class="val" style="color: #059669;">R$ ${item.avgSenha.toFixed(2).replace('.', ',')}</td>
                    </tr>
                    <tr>
                        <td>Markup:</td>
                        <td class="val" style="color: #d97706;">${item.avgMarkup.toFixed(2)}x (${item.avgMargin.toFixed(1)}%)</td>
                        <td>PDV Total / Fat.:</td>
                        <td class="val" style="color: #4f46e5;">R$ ${item.totalVenda.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
                    </tr>
                </table>
            </div>
        `;
    });

    printHtml += `
            </div>
            <script>
                window.onload = function() {
                    window.print();
                };
            </script>
        </body>
        </html>
    `;

    printWindow.document.open();
    printWindow.document.write(printHtml);
    printWindow.document.close();
}


function exportRankingToExcel() {
    const skuMap = {};
    const globalTotalQtde = state.filteredProducts.reduce((sum, p) => sum + p.qtde, 0) || 1;

    state.filteredProducts.forEach(p => {
        const code = p.code;
        if (!skuMap[code]) {
            skuMap[code] = {
                code: code,
                desc: p.desc,
                category: p.category,
                time: p.time,
                tipo: p.tipo,
                totalQtde: 0,
                lotCount: 0,
                totalCusto: 0,
                totalVenda: 0
            };
        }
        skuMap[code].totalQtde += p.qtde;
        skuMap[code].lotCount += 1;
        skuMap[code].totalCusto += p.totalCusto;
        skuMap[code].totalVenda += p.totalVenda;
    });

    const rankedList = Object.values(skuMap);
    rankedList.sort((a, b) => b.totalQtde - a.totalQtde);

    const dataToExport = rankedList.map((item, idx) => ({
        'Posição': idx + 1,
        'Time': item.time || '',
        'Tipo (Coluna B)': item.tipo || '',
        'Código SKU': item.code,
        'Descrição': item.desc,
        'Quantidade Total (Peças)': item.totalQtde,
        '% do Volume Total': Number(((item.totalQtde / globalTotalQtde) * 100).toFixed(2)),
        'Qtd. de Lotes': item.lotCount,
        'Custo Oneda Médio (R$)': Number((item.totalCusto / item.totalQtde).toFixed(2)),
        'PDV (Cliente) Médio (R$)': Number((item.totalVenda / item.totalQtde).toFixed(2)),
        'PDV Total / Fat. (R$)': Number(item.totalVenda.toFixed(2)),
        'Lucro Total (R$)': Number((item.totalVenda - item.totalCusto).toFixed(2))
    }));

    const ws = XLSX.utils.json_to_sheet(dataToExport);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Ranking Produtos');

    const dateStr = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `Ranking_Mais_Vendidos_Oneda_${dateStr}.xlsx`);
}

// RENDER VIEW 3: GROUPED BY PDV (CLIENTE)
function renderGroupedByPrice() {
    const container = document.getElementById('grouped-price-container');
    if (!container) return;

    const products = state.filteredProducts;
    if (products.length === 0) {
        container.innerHTML = `
            <div class="py-16 text-center glass rounded-2xl border border-slate-800">
                <i class="fa-solid fa-box-open text-4xl text-slate-600 mb-3"></i>
                <h3 class="text-base font-bold text-white">Nenhum produto encontrado neste filtro</h3>
            </div>
        `;
        return;
    }

    const groups = {};
    products.forEach(p => {
        const key = p.senha > 0 ? p.senha : 0;
        if (!groups[key]) {
            groups[key] = {
                price: key,
                label: key > 0 ? formatCurrency(key) : 'Sem PDV Definido',
                products: [],
                totalQtde: 0,
                totalRevenue: 0,
                totalCost: 0
            };
        }
        groups[key].products.push(p);
        groups[key].totalQtde += p.qtde;
        groups[key].totalRevenue += p.totalVenda;
        groups[key].totalCost += p.totalCusto;
    });

    const sortedKeys = Object.keys(groups).sort((a, b) => {
        const numA = parseFloat(a);
        const numB = parseFloat(b);
        if (numA === 0) return 1;
        if (numB === 0) return -1;
        return numB - numA;
    });

    let html = '';
    sortedKeys.forEach(key => {
        const grp = groups[key];
        const avgCost = grp.products.length > 0 ? grp.totalCost / grp.totalQtde : 0;
        const avgMarkup = grp.price > 0 && avgCost > 0 ? (grp.price / avgCost) : 0;
        const avgMargin = grp.price > 0 ? (((grp.price - avgCost) / grp.price) * 100) : 0;

        html += `
            <section class="price-group-section glass p-6 rounded-3xl border border-slate-800 shadow-2xl space-y-6">
                <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
                    <div class="flex items-center gap-3.5">
                        <div class="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center">
                            <i class="fa-solid fa-tag text-xl text-emerald-400"></i>
                        </div>
                        <div>
                            <div class="flex items-center gap-2.5">
                                <h2 class="text-2xl font-extrabold font-heading text-emerald-400">${grp.label}</h2>
                                <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-800 text-slate-300 border border-slate-700">
                                    ${grp.products.length} lotes
                                </span>
                            </div>
                            <p class="text-xs text-slate-400 mt-0.5">Grupo de produtos com PDV (Cliente) em ${grp.label}</p>
                        </div>
                    </div>

                    <div class="flex flex-wrap items-center gap-4 bg-slate-900/90 px-4 py-2.5 rounded-2xl border border-slate-800 text-xs font-mono">
                        <div>
                            <span class="text-slate-400 block text-[10px] uppercase">Volume Total:</span>
                            <span class="font-bold text-white text-sm">${formatNumber(grp.totalQtde)} pçs</span>
                        </div>
                        <div class="border-l border-slate-800 pl-4">
                            <span class="text-slate-400 block text-[10px] uppercase">Custo Oneda Médio:</span>
                            <span class="font-bold text-rose-300 text-sm">${formatCurrency(avgCost)}</span>
                        </div>
                        <div class="border-l border-slate-800 pl-4">
                            <span class="text-slate-400 block text-[10px] uppercase">Markup Médio:</span>
                            <span class="font-bold text-amber-300 text-sm">${avgMarkup > 0 ? `${avgMarkup.toFixed(2)}x` : '-'} (${avgMargin.toFixed(1)}%)</span>
                        </div>
                        <div class="border-l border-slate-800 pl-4">
                            <span class="text-slate-400 block text-[10px] uppercase">PDV Total:</span>
                            <span class="font-bold text-indigo-300 text-sm">${formatCompactMoney(grp.totalRevenue)}</span>
                        </div>
                    </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    ${grp.products.map(p => generateProductCardHtml(p)).join('')}
                </div>
            </section>
        `;
    });

    container.innerHTML = html;
}

// RENDER VIEW 4: ANALYTICAL TABLE
function renderTable() {
    const tbody = document.getElementById('table-body');
    if (!tbody) return;

    const total = state.filteredProducts.length;
    let startIdx = 0;
    let endIdx = total;

    if (state.tablePageSize !== 'all') {
        const pageSize = parseInt(state.tablePageSize, 10);
        startIdx = (state.tablePage - 1) * pageSize;
        endIdx = Math.min(startIdx + pageSize, total);
    }

    const pageProducts = state.filteredProducts.slice(startIdx, endIdx);

    let html = '';
    pageProducts.forEach(p => {
        const marginColor = p.senha <= 0 ? 'text-slate-500' : p.marginPct >= 60 ? 'text-emerald-400' : p.marginPct >= 40 ? 'text-amber-400' : 'text-rose-400';
        
        html += `
            <tr class="hover:bg-slate-800/40 transition group cursor-pointer" onclick="openProductModal(${p.id})">
                <td class="p-2 text-center" onclick="event.stopPropagation()">
                    <div class="w-12 h-12 rounded-xl overflow-hidden bg-[#0a0f1d] mx-auto border border-slate-800 cursor-pointer p-1 flex items-center justify-center" onclick="openProductModal(${p.id})">
                        <img src="${p.image}" alt="${p.code}" class="w-full h-full object-contain" onerror="this.onerror=null; this.src='images/' + encodeURIComponent('${p.baseCode}') + '.jpg';">
                    </div>
                </td>
                <td class="p-3 text-slate-400 text-xs font-mono font-bold">
                    ${p.time || '-'}
                </td>
                <td class="p-3 text-cyan-300 text-xs font-bold uppercase">
                    ${p.tipo || '-'}
                </td>
                <td class="p-3 font-bold text-indigo-300 group-hover:text-cyan-300 transition">
                    ${p.code}
                </td>
                <td class="p-3 font-sans text-slate-300 max-w-[280px] truncate" title="${p.desc}">
                    ${p.desc}
                </td>
                <td class="p-3 text-right font-bold text-white">
                    ${formatNumber(p.qtde)}
                </td>
                <td class="p-3 text-right text-rose-300 font-bold">
                    ${formatCurrency(p.preco)}
                </td>
                <td class="p-3 text-right font-extrabold text-emerald-400 text-xs">
                    ${p.senha > 0 ? formatCurrency(p.senha) : '<span class="text-slate-500 font-normal">A Definir</span>'}
                </td>
                <td class="p-3 text-right text-amber-300 font-bold">
                    ${p.markup > 0 ? `${p.markup}x` : '-'}
                </td>
                <td class="p-3 text-right font-bold ${marginColor}">
                    ${p.marginPct > 0 ? `${p.marginPct}%` : '-'}
                </td>
                <td class="p-3 text-right text-slate-400">
                    ${formatCurrency(p.totalCusto)}
                </td>
                <td class="p-3 text-right text-indigo-300 font-semibold">
                    ${p.totalVenda > 0 ? formatCurrency(p.totalVenda) : '-'}
                </td>
                <td class="p-3 text-right font-bold text-emerald-400">
                    ${p.lucroTotal > 0 ? formatCurrency(p.lucroTotal) : '-'}
                </td>
                <td class="p-3 text-center" onclick="event.stopPropagation()">
                    <button onclick="toggleCompare(${p.id})" class="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-cyan-400 transition" title="Comparar este produto">
                        <i class="fa-solid fa-code-compare text-xs"></i>
                    </button>
                </td>
            </tr>
        `;
    });

    tbody.innerHTML = html;

    document.getElementById('page-start').textContent = total > 0 ? startIdx + 1 : 0;
    document.getElementById('page-end').textContent = endIdx;
    document.getElementById('page-total').textContent = total;

    renderPaginationButtons(total);
}

function renderPaginationButtons(total) {
    const container = document.getElementById('pagination-buttons');
    if (!container) return;

    if (state.tablePageSize === 'all') {
        container.innerHTML = '';
        return;
    }

    const pageSize = parseInt(state.tablePageSize, 10);
    const totalPages = Math.ceil(total / pageSize) || 1;

    let html = `
        <button onclick="setTablePage(1)" ${state.tablePage === 1 ? 'disabled' : ''} class="px-2 py-1 rounded bg-slate-800 text-slate-300 disabled:opacity-40 text-xs">
            <i class="fa-solid fa-angles-left"></i>
        </button>
        <button onclick="setTablePage(${state.tablePage - 1})" ${state.tablePage === 1 ? 'disabled' : ''} class="px-2.5 py-1 rounded bg-slate-800 text-slate-300 disabled:opacity-40 text-xs">
            Anterior
        </button>
        <span class="px-3 py-1 font-bold text-indigo-400">${state.tablePage} / ${totalPages}</span>
        <button onclick="setTablePage(${state.tablePage + 1})" ${state.tablePage === totalPages ? 'disabled' : ''} class="px-2.5 py-1 rounded bg-slate-800 text-slate-300 disabled:opacity-40 text-xs">
            Próxima
        </button>
        <button onclick="setTablePage(${totalPages})" ${state.tablePage === totalPages ? 'disabled' : ''} class="px-2 py-1 rounded bg-slate-800 text-slate-300 disabled:opacity-40 text-xs">
            <i class="fa-solid fa-angles-right"></i>
        </button>
    `;

    container.innerHTML = html;
}

function setTablePage(pageNum) {
    state.tablePage = pageNum;
    renderTable();
}

function changePageSize() {
    state.tablePageSize = document.getElementById('table-page-size').value;
    state.tablePage = 1;
    renderTable();
}

function sortTableBy(colName) {
    if (state.tableSortCol === colName) {
        state.tableSortDir = state.tableSortDir === 'asc' ? 'desc' : 'asc';
    } else {
        state.tableSortCol = colName;
        state.tableSortDir = 'desc';
    }

    state.filteredProducts.sort((a, b) => {
        let valA = a[colName];
        let valB = b[colName];
        if (typeof valA === 'string') {
            return state.tableSortDir === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
        }
        return state.tableSortDir === 'asc' ? valA - valB : valB - valA;
    });

    renderTable();
}

// RENDER VIEW 5: CHARTS
function initCharts() {
    const ctxScatter = document.getElementById('chart-scatter');
    if (ctxScatter) {
        state.charts.scatter = new Chart(ctxScatter, {
            type: 'scatter',
            data: { datasets: [] },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: (ctx) => {
                                const p = ctx.raw.product;
                                return `${p.code} (${p.tipo}): Custo Oneda R$ ${p.preco.toFixed(2)} -> PDV R$ ${p.senha.toFixed(2)} (${p.marginPct}% margem)`;
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        title: { display: true, text: 'Custo Oneda (R$)', color: '#94a3b8' },
                        grid: { color: 'rgba(255,255,255,0.05)' },
                        ticks: { color: '#94a3b8' }
                    },
                    y: {
                        title: { display: true, text: 'PDV - Cliente (R$)', color: '#94a3b8' },
                        grid: { color: 'rgba(255,255,255,0.05)' },
                        ticks: { color: '#94a3b8' }
                    }
                }
            }
        });
    }

    const ctxPrice = document.getElementById('chart-price-distribution');
    if (ctxPrice) {
        state.charts.priceDist = new Chart(ctxPrice, {
            type: 'bar',
            data: { labels: [], datasets: [] },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: { grid: { display: false }, ticks: { color: '#94a3b8' } },
                    y: {
                        title: { display: true, text: 'Quantidade de Peças', color: '#94a3b8' },
                        grid: { color: 'rgba(255,255,255,0.05)' },
                        ticks: { color: '#94a3b8' }
                    }
                }
            }
        });
    }

    const ctxCat = document.getElementById('chart-categories');
    if (ctxCat) {
        state.charts.categories = new Chart(ctxCat, {
            type: 'doughnut',
            data: { labels: [], datasets: [] },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { position: 'bottom', labels: { color: '#94a3b8', font: { size: 10 } } }
                }
            }
        });
    }

    const ctxTop = document.getElementById('chart-top-revenue');
    if (ctxTop) {
        state.charts.topRevenue = new Chart(ctxTop, {
            type: 'bar',
            data: { labels: [], datasets: [] },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                indexAxis: 'y',
                plugins: { legend: { display: false } },
                scales: {
                    x: {
                        grid: { color: 'rgba(255,255,255,0.05)' },
                        ticks: { color: '#94a3b8', callback: (v) => formatCompactMoney(v) }
                    },
                    y: { grid: { display: false }, ticks: { color: '#94a3b8', font: { family: 'monospace', size: 11 } } }
                }
            }
        });
    }

    updateCharts();
}

function updateCharts() {
    const products = state.filteredProducts;

    if (state.charts.scatter) {
        const scatterData = products
            .filter(p => p.preco > 0 && p.senha > 0)
            .map(p => ({
                x: p.preco,
                y: p.senha,
                product: p
            }));

        state.charts.scatter.data.datasets = [{
            label: 'Produtos',
            data: scatterData,
            backgroundColor: 'rgba(99, 102, 241, 0.75)',
            borderColor: '#818cf8',
            pointRadius: 5,
            pointHoverRadius: 8
        }];
        state.charts.scatter.update();
    }

    if (state.charts.priceDist) {
        const buckets = {};
        products.forEach(p => {
            const label = p.senha > 0 ? formatCurrency(p.senha) : 'Sem PDV';
            buckets[label] = (buckets[label] || 0) + p.qtde;
        });

        state.charts.priceDist.data.labels = Object.keys(buckets);
        state.charts.priceDist.data.datasets = [{
            label: 'Volume de Peças',
            data: Object.values(buckets),
            backgroundColor: [
                '#38bdf8', '#06b6d4', '#10b981', '#6366f1', '#a855f7', '#ec4899', '#f43f5e', '#fb7185', '#64748b'
            ],
            borderRadius: 6
        }];
        state.charts.priceDist.update();
    }

    if (state.charts.categories) {
        const catMap = {};
        products.forEach(p => {
            const key = p.tipo || p.category;
            catMap[key] = (catMap[key] || 0) + p.qtde;
        });

        state.charts.categories.data.labels = Object.keys(catMap);
        state.charts.categories.data.datasets = [{
            data: Object.values(catMap),
            backgroundColor: [
                '#6366f1', '#06b6d4', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#64748b'
            ],
            borderWidth: 0
        }];
        state.charts.categories.update();
    }

    if (state.charts.topRevenue) {
        const top10 = [...products]
            .filter(p => p.totalVenda > 0)
            .sort((a, b) => b.totalVenda - a.totalVenda)
            .slice(0, 10);

        state.charts.topRevenue.data.labels = top10.map(p => `${p.code} (${p.tipo || p.category})`);
        state.charts.topRevenue.data.datasets = [{
            label: 'PDV Total (Faturamento)',
            data: top10.map(p => p.totalVenda),
            backgroundColor: '#10b981',
            borderRadius: 6
        }];
        state.charts.topRevenue.update();
    }
}

// RENDER VIEW 6: SIMULATOR
function setSimMode(mode) {
    state.simMode = mode;
    document.getElementById('sim-btn-percent').className = mode === 'percent' 
        ? 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white flex-1 transition' 
        : 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 text-slate-300 hover:text-white flex-1 transition';
    document.getElementById('sim-btn-markup').className = mode === 'target_markup' 
        ? 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-600 text-white flex-1 transition' 
        : 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 text-slate-300 hover:text-white flex-1 transition';
    runSimulation();
}

function runSimulation() {
    const priceAdjustmentPct = parseFloat(document.getElementById('sim-price-slider').value);
    const targetMarkup = parseFloat(document.getElementById('sim-markup-slider').value);

    document.getElementById('sim-price-val').textContent = `${priceAdjustmentPct >= 0 ? '+' : ''}${priceAdjustmentPct}%`;
    document.getElementById('sim-markup-val').textContent = `${targetMarkup.toFixed(1)}x`;

    const products = state.allProducts;
    let baseRevenue = 0;
    let baseProfit = 0;
    let baseCost = 0;

    let simRevenue = 0;
    let simProfit = 0;

    products.forEach(p => {
        const itemCost = p.totalCusto;
        const itemOriginalRevenue = p.totalVenda > 0 ? p.totalVenda : (p.qtde * p.preco * 2.5);
        baseCost += itemCost;
        baseRevenue += itemOriginalRevenue;
        baseProfit += (itemOriginalRevenue - itemCost);

        let newUnitSenha = p.senha;
        if (state.simMode === 'percent') {
            newUnitSenha = p.senha > 0 ? p.senha * (1 + priceAdjustmentPct / 100) : p.preco * 2.5 * (1 + priceAdjustmentPct / 100);
        } else if (state.simMode === 'target_markup') {
            newUnitSenha = Math.max(p.senha, p.preco * targetMarkup);
        }

        const newTotalVenda = p.qtde * newUnitSenha;
        simRevenue += newTotalVenda;
        simProfit += (newTotalVenda - itemCost);
    });

    const simMargin = simRevenue > 0 ? (((simRevenue - baseCost) / simRevenue) * 100) : 0;
    const simMarkup = baseCost > 0 ? (simRevenue / baseCost) : 0;

    const diffRevenue = simRevenue - baseRevenue;
    const diffProfit = simProfit - baseProfit;

    document.getElementById('sim-result-revenue').textContent = formatCompactMoney(simRevenue);
    document.getElementById('sim-diff-revenue').innerHTML = `Variação: <strong class="${diffRevenue >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${diffRevenue >= 0 ? '+' : ''}${formatCompactMoney(diffRevenue)}</strong>`;

    document.getElementById('sim-result-profit').textContent = formatCompactMoney(simProfit);
    document.getElementById('sim-diff-profit').innerHTML = `Variação: <strong class="${diffProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${diffProfit >= 0 ? '+' : ''}${formatCompactMoney(diffProfit)}</strong>`;

    document.getElementById('sim-result-margin').textContent = `${simMargin.toFixed(1)}%`;
    document.getElementById('sim-diff-margin').textContent = `Markup Projetado: ${simMarkup.toFixed(2)}x`;
}

// RENDER VIEW 7: COMPARATOR
function toggleCompare(id) {
    const product = state.allProducts.find(p => p.id === id);
    if (!product) return;

    const idx = state.comparisonList.findIndex(p => p.id === id);
    if (idx >= 0) {
        state.comparisonList.splice(idx, 1);
    } else {
        if (state.comparisonList.length >= 4) {
            alert('Você pode comparar até 4 produtos simultaneamente.');
            return;
        }
        state.comparisonList.push(product);
    }

    updateCompareBadge();
    renderCards();
    renderGroupedByPrice();
    renderTable();
    if (state.currentView === 'comparator') renderComparison();
}

function updateCompareBadge() {
    const badge = document.getElementById('compare-badge');
    if (!badge) return;
    badge.textContent = state.comparisonList.length;
    badge.classList.toggle('hidden', state.comparisonList.length === 0);
}

function clearComparison() {
    state.comparisonList = [];
    updateCompareBadge();
    renderCards();
    renderGroupedByPrice();
    renderTable();
    renderComparison();
}

function renderComparison() {
    const container = document.getElementById('compare-grid');
    const emptyState = document.getElementById('compare-empty');
    if (!container) return;

    if (state.comparisonList.length === 0) {
        container.innerHTML = '';
        if (emptyState) emptyState.classList.remove('hidden');
        return;
    }
    if (emptyState) emptyState.classList.add('hidden');

    let html = '';
    state.comparisonList.forEach(p => {
        html += `
            <div class="glass-card rounded-2xl overflow-hidden p-4 flex flex-col justify-between space-y-3 relative border border-slate-700">
                <button onclick="toggleCompare(${p.id})" class="absolute top-2 right-2 w-7 h-7 rounded-full bg-slate-800/90 text-slate-400 hover:text-rose-400 flex items-center justify-center transition" title="Remover da comparação">
                    <i class="fa-solid fa-xmark text-xs"></i>
                </button>

                <div class="aspect-[4/5] bg-[#0c1222] rounded-xl overflow-hidden p-2 flex items-center justify-center border border-slate-800">
                    <img src="${p.image}" alt="${p.code}" class="w-full h-full object-contain" onerror="this.onerror=null; this.src='images/' + encodeURIComponent('${p.baseCode}') + '.jpg';">
                </div>

                <div>
                    <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-500/20 text-indigo-300 uppercase">${p.time ? `${p.time} &bull; ` : ''}${p.tipo || p.category}</span>
                    <h4 class="font-mono text-sm font-bold text-white mt-1">${p.code}</h4>
                    <p class="text-xs text-slate-400 line-clamp-2 mt-0.5">${p.desc}</p>
                </div>

                <div class="space-y-2 bg-slate-900/90 p-3 rounded-xl border border-slate-800 text-xs font-mono">
                    <div class="flex justify-between">
                        <span class="text-slate-400">Volume:</span>
                        <span class="font-bold text-white">${formatNumber(p.qtde)} pçs</span>
                    </div>
                    <div class="flex justify-between">
                        <span class="text-slate-400">Custo Oneda:</span>
                        <span class="font-bold text-rose-300">${formatCurrency(p.preco)}</span>
                    </div>
                    <div class="flex justify-between">
                        <span class="text-slate-400">PDV (Cliente):</span>
                        <span class="font-bold text-emerald-400">${p.senha > 0 ? formatCurrency(p.senha) : 'A Definir'}</span>
                    </div>
                    <div class="flex justify-between">
                        <span class="text-slate-400">Markup:</span>
                        <span class="font-bold text-amber-300">${p.markup > 0 ? `${p.markup}x` : '-'}</span>
                    </div>
                    <div class="flex justify-between">
                        <span class="text-slate-400">Margem Bruta %:</span>
                        <span class="font-bold text-emerald-400">${p.marginPct}%</span>
                    </div>
                    <div class="flex justify-between pt-1 border-t border-slate-800">
                        <span class="text-slate-400">Lucro Lote:</span>
                        <span class="font-bold text-indigo-300">${formatCompactMoney(p.lucroTotal)}</span>
                    </div>
                </div>
            </div>
        `;
    });

    container.innerHTML = html;
}

// PRODUCT DETAIL MODAL
function openProductModal(id) {
    const product = state.allProducts.find(p => p.id === id);
    if (!product) return;

    const relatedBatches = state.allProducts.filter(p => p.baseCode === product.baseCode);
    const totalRelatedQtde = relatedBatches.reduce((sum, b) => sum + b.qtde, 0);

    const modal = document.getElementById('modal-product');
    const modalBody = document.getElementById('modal-body');

    modalBody.innerHTML = `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div class="aspect-[4/5] rounded-2xl overflow-hidden bg-[#0a0f1d] border border-slate-800 relative group flex items-center justify-center p-4">
                <img src="${product.image}" alt="${product.code}" class="w-full h-full object-contain" onerror="this.onerror=null; this.src='images/' + encodeURIComponent('${product.baseCode}') + '.jpg';">
                <a href="${product.image}" target="_blank" class="absolute bottom-3 right-3 px-3 py-1.5 rounded-xl bg-black/80 hover:bg-black text-white text-xs font-medium flex items-center gap-1.5 backdrop-blur-md transition shadow">
                    <i class="fa-solid fa-expand"></i> Ficha em Alta Resolução
                </a>
            </div>

            <div class="flex flex-col justify-between space-y-4">
                <div>
                    <div class="flex items-center gap-2 mb-2">
                        <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 uppercase">
                            ${product.time ? `${product.time} &bull; ` : ''}${product.tipo || product.category}
                        </span>
                        ${product.opCode ? `<span class="px-2 py-0.5 rounded-full text-xs font-mono bg-slate-800 text-slate-400">OP: ${product.opCode}</span>` : ''}
                    </div>

                    <h2 class="text-2xl font-bold font-mono text-white tracking-tight">${product.code}</h2>
                    <p class="text-sm text-slate-300 mt-1">${product.desc}</p>
                </div>

                <div class="grid grid-cols-2 gap-3">
                    <div class="bg-slate-900/90 p-3 rounded-xl border border-slate-800">
                        <span class="text-[11px] text-slate-400 uppercase font-semibold">Custo Oneda</span>
                        <div class="text-lg font-bold font-mono text-rose-400 mt-0.5">${formatCurrency(product.preco)}</div>
                    </div>
                    <div class="bg-slate-900/90 p-3 rounded-xl border border-slate-800">
                        <span class="text-[11px] text-slate-400 uppercase font-semibold">PDV (Cliente)</span>
                        <div class="text-lg font-bold font-mono text-emerald-400 mt-0.5">${product.senha > 0 ? formatCurrency(product.senha) : 'A Definir'}</div>
                    </div>
                    <div class="bg-slate-900/90 p-3 rounded-xl border border-slate-800">
                        <span class="text-[11px] text-slate-400 uppercase font-semibold">Markup Multiplicador</span>
                        <div class="text-lg font-bold font-mono text-amber-400 mt-0.5">${product.markup > 0 ? `${product.markup}x` : '-'}</div>
                    </div>
                    <div class="bg-slate-900/90 p-3 rounded-xl border border-slate-800">
                        <span class="text-[11px] text-slate-400 uppercase font-semibold">Margem Bruta</span>
                        <div class="text-lg font-bold font-mono text-emerald-400 mt-0.5">${product.marginPct > 0 ? `${product.marginPct}%` : '-'}</div>
                    </div>
                </div>

                <div class="bg-slate-900/90 p-3.5 rounded-xl border border-slate-800 space-y-2 text-xs">
                    <div class="flex justify-between text-slate-300">
                        <span>Quantidade deste Lote:</span>
                        <strong class="font-mono text-white text-sm">${formatNumber(product.qtde)} peças</strong>
                    </div>
                    <div class="flex justify-between text-slate-300">
                        <span>Custo Total Oneda:</span>
                        <strong class="font-mono text-rose-300">${formatCurrency(product.totalCusto)}</strong>
                    </div>
                    <div class="flex justify-between text-slate-300">
                        <span>PDV Total Estimado:</span>
                        <strong class="font-mono text-indigo-300">${formatCurrency(product.totalVenda)}</strong>
                    </div>
                    <div class="flex justify-between text-slate-300 pt-1.5 border-t border-slate-800">
                        <span>Lucro Bruto Projetado:</span>
                        <strong class="font-mono text-emerald-400">${formatCurrency(product.lucroTotal)}</strong>
                    </div>
                </div>

                ${relatedBatches.length > 1 ? `
                    <div class="pt-2">
                        <span class="text-xs font-semibold text-slate-400 block mb-2">
                            <i class="fa-solid fa-boxes-packing mr-1"></i> Outros lotes deste modelo (${relatedBatches.length} entradas, ${formatNumber(totalRelatedQtde)} pçs totais):
                        </span>
                        <div class="max-h-28 overflow-y-auto divide-y divide-slate-800 text-[11px] bg-slate-900/80 rounded-xl p-2 border border-slate-800">
                            ${relatedBatches.map(b => `
                                <div class="py-1.5 flex items-center justify-between font-mono ${b.id === product.id ? 'text-indigo-300 font-bold' : 'text-slate-400'}">
                                    <span>${b.code} ${b.opCode ? `(${b.opCode})` : ''}</span>
                                    <span>${formatNumber(b.qtde)} pçs &bull; ${formatCurrency(b.preco)} -> ${b.senha > 0 ? formatCurrency(b.senha) : 'S/ PDV'}</span>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                ` : ''}

                <div class="flex items-center gap-2 pt-2">
                    <button onclick="toggleCompare(${product.id}); closeProductModal();" class="flex-1 py-2 rounded-xl bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-300 border border-cyan-500/30 text-xs font-semibold transition flex items-center justify-center gap-2">
                        <i class="fa-solid fa-code-compare"></i> Comparar este Produto
                    </button>
                    <button onclick="copyProductData(${product.id})" class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition flex items-center gap-2">
                        <i class="fa-regular fa-copy"></i> Copiar Dados
                    </button>
                </div>
            </div>
        </div>
    `;

    modal.classList.add('open');
}

function closeProductModal() {
    const modal = document.getElementById('modal-product');
    if (modal) modal.classList.remove('open');
}

function copyProductData(id) {
    const p = state.allProducts.find(item => item.id === id);
    if (!p) return;
    const text = `Código: ${p.code}\nDescrição: ${p.desc}\nTime: ${p.time}\nTipo: ${p.tipo}\nQuantidade: ${p.qtde}\nCusto Oneda: R$ ${p.preco.toFixed(2)}\nPDV (Cliente): R$ ${p.senha.toFixed(2)}\nMarkup: ${p.markup}x\nMargem: ${p.marginPct}%`;
    navigator.clipboard.writeText(text).then(() => {
        alert('Dados do produto copiados para a área de transferência!');
    });
}

// EXPORT TO EXCEL with updated headers
function exportToExcel() {
    const dataToExport = state.filteredProducts.map(p => ({
        'TIME': p.time || '',
        'TIPO': p.tipo || '',
        'Codigo': p.code,
        'Descricao': p.desc,
        'Qtde': p.qtde,
        'CUSTO ONEDA': p.preco,
        'PDV (cliente)': p.senha,
        'Markup (x)': p.markup,
        'Margem Bruta (%)': p.marginPct,
        'Custo Total Oneda (R$)': p.totalCusto,
        'PDV Total / Fat. (R$)': p.totalVenda,
        'Lucro Total (R$)': p.lucroTotal,
        'Tem Imagem': p.hasImage ? 'Sim' : 'Não'
    }));

    const ws = XLSX.utils.json_to_sheet(dataToExport);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Produtos Oneda');

    const dateStr = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `Oneda_Produtos_Custos_PDV_${dateStr}.xlsx`);
}

// =========================================================================
// UPLOAD DE IMAGENS ENGINE (DRAG & DROP + API ENDPOINT)
// =========================================================================
let selectedUploadFiles = [];

function openUploadModal() {
    const modal = document.getElementById('modal-upload');
    if (modal) {
        modal.classList.add('open');
        clearSelectedFiles();
        setupDragAndDrop();
    }
}

function closeUploadModal() {
    const modal = document.getElementById('modal-upload');
    if (modal) modal.classList.remove('open');
}

function setupDragAndDrop() {
    const dropZone = document.getElementById('drop-zone');
    if (!dropZone || dropZone.dataset.setup) return;
    dropZone.dataset.setup = 'true';

    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, preventDefaults, false);
    });

    function preventDefaults(e) {
        e.preventDefault();
        e.stopPropagation();
    }

    ['dragenter', 'dragover'].forEach(eventName => {
        dropZone.addEventListener(eventName, () => {
            dropZone.classList.add('border-indigo-400', 'bg-indigo-950/40');
        }, false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, () => {
            dropZone.classList.remove('border-indigo-400', 'bg-indigo-950/40');
        }, false);
    });

    dropZone.addEventListener('drop', (e) => {
        const dt = e.dataTransfer;
        const files = dt.files;
        handleFileSelect(files);
    }, false);
}

function handleFileSelect(files) {
    if (!files || files.length === 0) return;
    
    for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file.type.startsWith('image/') || file.name.match(/\.(jpg|jpeg|png|gif|webp)$/i)) {
            if (!selectedUploadFiles.some(f => f.name === file.name)) {
                selectedUploadFiles.push(file);
            }
        }
    }

    renderSelectedUploadFiles();
}

function clearSelectedFiles() {
    selectedUploadFiles = [];
    const input = document.getElementById('file-input-upload');
    if (input) input.value = '';
    
    const container = document.getElementById('upload-preview-container');
    const list = document.getElementById('upload-files-list');
    const progressBox = document.getElementById('upload-progress-box');
    
    if (container) container.classList.add('hidden');
    if (list) list.innerHTML = '';
    if (progressBox) progressBox.classList.add('hidden');
}

function renderSelectedUploadFiles() {
    const container = document.getElementById('upload-preview-container');
    const countLabel = document.getElementById('upload-file-count');
    const list = document.getElementById('upload-files-list');

    if (selectedUploadFiles.length === 0) {
        if (container) container.classList.add('hidden');
        return;
    }

    if (container) container.classList.remove('hidden');
    if (countLabel) countLabel.textContent = selectedUploadFiles.length;

    let html = '';
    selectedUploadFiles.forEach((file, index) => {
        const sizeKb = (file.size / 1024).toFixed(1);
        const skuGuess = file.name.replace(/\.[^/.]+$/, "");

        html += `
            <div class="py-2 px-3 flex items-center justify-between gap-3 text-xs">
                <div class="flex items-center gap-2.5 overflow-hidden">
                    <i class="fa-regular fa-image text-indigo-400 text-sm"></i>
                    <div class="truncate">
                        <span class="font-bold text-white font-mono block truncate">${file.name}</span>
                        <span class="text-[10px] text-slate-400">SKU vinculado: <strong class="text-cyan-300 font-mono">${skuGuess}</strong> &bull; ${sizeKb} KB</span>
                    </div>
                </div>
                <button onclick="removeSelectedFile(${index})" class="text-slate-500 hover:text-rose-400 transition p-1">
                    <i class="fa-solid fa-trash text-xs"></i>
                </button>
            </div>
        `;
    });

    if (list) list.innerHTML = html;
}

function removeSelectedFile(index) {
    selectedUploadFiles.splice(index, 1);
    renderSelectedUploadFiles();
}

async function uploadImagesToServer() {
    if (selectedUploadFiles.length === 0) {
        alert('Selecione ao menos uma imagem para enviar.');
        return;
    }

    const btn = document.getElementById('btn-submit-upload');
    const progressBox = document.getElementById('upload-progress-box');
    const statusText = document.getElementById('upload-status-text');
    const percentText = document.getElementById('upload-percent-text');
    const progressBar = document.getElementById('upload-progress-bar');

    if (btn) {
        btn.disabled = true;
        btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> <span>Enviando...</span>`;
    }
    if (progressBox) progressBox.classList.remove('hidden');

    const formData = new FormData();
    selectedUploadFiles.forEach(file => {
        formData.append('images', file, file.name);
    });

    try {
        if (progressBar) progressBar.style.width = '60%';
        if (percentText) percentText.textContent = '60%';

        const response = await fetch('/api/upload-images', {
            method: 'POST',
            body: formData
        });

        if (!response.ok) {
            throw new Error(`Erro no envio: ${response.statusText}`);
        }

        const data = await response.json();
        
        if (progressBar) progressBar.style.width = '100%';
        if (percentText) percentText.textContent = '100%';
        if (statusText) statusText.textContent = 'Imagens salvas com sucesso!';

        setTimeout(() => {
            showToast(`${selectedUploadFiles.length} foto(s) enviada(s) e vinculada(s) com sucesso!`);
            closeUploadModal();
            clearSelectedFiles();
            
            // Reload Google Sheets / data
            syncGoogleSheets(false);
            
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = `<i class="fa-solid fa-cloud-arrow-up"></i> <span>Confirmar e Salvar Imagens</span>`;
            }
        }, 800);

    } catch (err) {
        console.error('Upload Error:', err);
        alert('Não foi possível enviar as imagens diretamente via API (servidor estático). O atalho da Área de Trabalho também está disponível para sincronizar com 2 cliques!');
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = `<i class="fa-solid fa-cloud-arrow-up"></i> <span>Confirmar e Salvar Imagens</span>`;
        }
        if (progressBox) progressBox.classList.add('hidden');
    }
}

