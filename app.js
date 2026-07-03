// API adresi: Dışarı (başka sunucu/alt klasör) taşındığında burayı ayarlayın.
// Örnek: '' (mevcut sayfa ile aynı adres), '/' (site kökü), 'https://depoyazilim.vercel.app/'
var API_BASE = 'https://depoyazilim.vercel.app/';
function getApiUrl(path) {
    if (!path) return API_BASE;
    var base = (API_BASE || '').replace(/\/$/, '');
    var p = (path || '').replace(/^\//, '');
    return base ? (base + '/' + p) : p;
}

// Global değişkenler
var currentSection = 'dashboard';
var products = [];
var warehouses = [];
var customers = [];
var stockMovements = [];
var users = [];
var currentUser = null;
var editingUserId = null;
var transferOrderLines = [];
var transferOrders = [];
var orderLines = [];
var editingOrderId = null;
var approvalRequests = []; // Yönetici onay talepleri

// Transfer Doğrulama (Scanning) Değişkenleri
var currentTvOrder = null;
var tvScannedItems = {};
var tvIsManagerApproved = false;

// Arama için Türkçe karakter normalize etme
function normalizeTextForSearch(str) {
    return String(str || '')
        .toLowerCase()
        .replace(/ğ/g, 'g')
        .replace(/ü/g, 'u')
        .replace(/ş/g, 's')
        .replace(/ı/g, 'i')
        .replace(/i̇/g, 'i') // bazı tarayıcılarda büyük İ küçük i̇ olarak gelebilir
        .replace(/ö/g, 'o')
        .replace(/ç/g, 'c')
        .replace(/â|á|à|ä/g, 'a')
        .replace(/î|í|ì|ï/g, 'i')
        .replace(/û|ú|ù|ü/g, 'u')
        .replace(/ô|ó|ò|ö/g, 'o');
}

// Varsayılan sayfa izinleri (rol bazlı)
var defaultPermissions = {
    admin: {
        dashboard: true,
        operations: true,
        reports: true,
        pendingTransfers: true,
        orders: true,
        management: true,
        userManagement: true,
        editMovements: true,
        approveDeficiency: true
    },
    manager: {
        dashboard: true,
        operations: true,
        reports: true,
        pendingTransfers: true,
        orders: true,
        management: true,
        userManagement: true,
        editMovements: true,
        approveDeficiency: true
    },
    operator: {
        dashboard: true,
        operations: true,
        reports: false,
        pendingTransfers: true,
        orders: true,
        management: false,
        userManagement: false,
        editMovements: false,
        approveDeficiency: false
    },
    viewer: {
        dashboard: true,
        operations: false,
        reports: true,
        pendingTransfers: false,
        orders: false,
        management: false,
        userManagement: false,
        editMovements: false,
        approveDeficiency: false
    }
};

// Kullanıcının belirli bir sayfaya erişim yetkisi var mı?
function hasPermission(pageName) {
    if (!currentUser) return false;
    
    // Kullanıcının özel izinleri varsa önce onları kontrol et
    if (currentUser.permissions && typeof currentUser.permissions === 'object') {
        // İlgili anahtar açıkça tanımlıysa onu kullan
        if (Object.prototype.hasOwnProperty.call(currentUser.permissions, pageName)) {
            return currentUser.permissions[pageName] === true;
        }
        // Tanımlı değilse rolün varsayılan izinlerine düş
    }
    
    // Yoksa rol bazlı varsayılan izinleri kullan
    const role = currentUser.role || 'viewer';
    const rolePerms = defaultPermissions[role] || defaultPermissions.viewer;
    return rolePerms[pageName] === true;
}

// Kullanıcı yönetimine erişim kontrolü (sadece admin ve manager)
function canAccessUserManagement() {
    if (!currentUser) return false;
    return currentUser.role === 'admin' || currentUser.role === 'manager';
}

// Stok hareketlerini düzenleme yetkisi var mı?
function canEditMovements() {
    if (!currentUser) return false;
    if (currentUser.role === 'admin') return true;
    const perms = currentUser.permissions || defaultPermissions[currentUser.role] || {};
    return perms.editMovements === true;
}

// Menü ve sayfa erişimlerini güncelle
function updateMenuVisibility() {
    if (!currentUser) return;
    
    // Nav menü öğeleri
    const navItems = {
        navDashboard: 'dashboard',
        navOperations: 'operations',
        navReports: 'reports',
        navPendingTransfers: 'pendingTransfers',
        navManagement: 'management'
    };
    
    Object.keys(navItems).forEach(navId => {
        const el = document.getElementById(navId);
        if (el) {
            el.style.display = hasPermission(navItems[navId]) ? '' : 'none';
        }
    });

    // Bildirim ikonu güncelle
    updateNotificationBadge();
    
    // Kullanıcı yönetimi menü öğesi (sadece admin/manager)
    const userMgmtItem = document.getElementById('userManagementMenuItem');
    const userMgmtDivider = document.getElementById('userManagementDivider');
    if (userMgmtItem) {
        userMgmtItem.style.display = canAccessUserManagement() ? '' : 'none';
    }
    if (userMgmtDivider) {
        userMgmtDivider.style.display = canAccessUserManagement() ? '' : 'none';
    }
}

// İzin checkbox'larını seç/kaldır
function selectAllPermissions() {
    document.getElementById('permDashboard').checked = true;
    document.getElementById('permOperations').checked = true;
    document.getElementById('permReports').checked = true;
    document.getElementById('permManagement').checked = true;
    // userManagement rol bazlı otomatik ayarlanır
}

function clearAllPermissions() {
    document.getElementById('permDashboard').checked = false;
    document.getElementById('permOperations').checked = false;
    document.getElementById('permReports').checked = false;
    document.getElementById('permManagement').checked = false;
}

// Rol değiştiğinde izinleri otomatik ayarla
function onUserRoleChange() {
    const role = document.getElementById('userRole').value;
    const permUserMgmt = document.getElementById('permUserManagement');
    const permEditMovements = document.getElementById('permEditMovements');
    
    // Kullanıcı yönetimi izni sadece admin/manager için aktif
    if (permUserMgmt) {
        if (role === 'admin' || role === 'manager') {
            permUserMgmt.disabled = false;
            permUserMgmt.checked = true;
        } else {
            permUserMgmt.disabled = true;
            permUserMgmt.checked = false;
        }
    }
    
    // Rol bazlı varsayılan izinleri ayarla
    const rolePerms = defaultPermissions[role] || defaultPermissions.viewer;
    document.getElementById('permDashboard').checked = rolePerms.dashboard;
    document.getElementById('permOperations').checked = rolePerms.operations;
    document.getElementById('permReports').checked = rolePerms.reports;
    document.getElementById('permManagement').checked = rolePerms.management;
    
    const permApproveDeficiency = document.getElementById('permApproveDeficiency');
    if (permApproveDeficiency) {
        permApproveDeficiency.checked = rolePerms.approveDeficiency === true;
    }

    // Stok hareketi düzenleme varsayılanı: yönetici/müdür için açık, diğerleri kapalı ama admin isterse açabilir
    if (permEditMovements) {
        if (role === 'admin' || role === 'manager') {
            permEditMovements.disabled = false;
            permEditMovements.checked = true;
        } else {
            permEditMovements.disabled = false;
            permEditMovements.checked = false;
        }
    }
}

// LocalStorage yardımcıları (offline/yerel yedek)
function getLocalList(key) {
    try {
        const raw = localStorage.getItem(key);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
        return [];
    }
}

function setLocalList(key, list) {
    try {
        localStorage.setItem(key, JSON.stringify(Array.isArray(list) ? list : []));
    } catch (e) {
        // ignore
    }
}

function normalizeHeaderKey(str) {
    if (!str) return '';
    // Türkçe karakterleri normalize et (normalizeTurkishChars fonksiyonunu kullanabiliriz)
    let s = normalizeTurkishChars(String(str).trim().toLowerCase());
    // Alfanümerik olmayanları alt çizgi yap, baştaki/sondaki alt çizgileri temizle
    return s.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

function detectCsvDelimiter(line) {
    const commas = (line.match(/,/g) || []).length;
    const semis = (line.match(/;/g) || []).length;
    // TR'de sık ; kullanılır
    return semis > commas ? ';' : ',';
}

// Basit CSV parser (tırnaklı alanları destekler)
function parseCsv(text) {
    const cleaned = String(text || '').replace(/^\uFEFF/, ''); // BOM
    const lines = cleaned.split(/\r?\n/).filter(l => l.trim().length > 0);
    if (lines.length === 0) return { headers: [], rows: [] };

    const delimiter = detectCsvDelimiter(lines[0]);

    const parseLine = (line) => {
        const out = [];
        let cur = '';
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if (ch === '"') {
                if (inQuotes && line[i + 1] === '"') {
                    cur += '"';
                    i++;
                } else {
                    inQuotes = !inQuotes;
                }
            } else if (ch === delimiter && !inQuotes) {
                out.push(cur);
                cur = '';
            } else {
                cur += ch;
            }
        }
        out.push(cur);
        return out.map(v => String(v).trim());
    };

    const headers = parseLine(lines[0]).map(h => h.trim());
    const rows = [];
    for (let i = 1; i < lines.length; i++) {
        const cols = parseLine(lines[i]);
        // satır kolon sayısı header'dan azsa doldur
        while (cols.length < headers.length) cols.push('');
        const obj = {};
        headers.forEach((h, idx) => obj[h] = cols[idx] ?? '');
        rows.push(obj);
    }
    return { headers, rows };
}

function mergeByKey(primaryList, secondaryList, keyFn) {
    const map = new Map();
    (secondaryList || []).forEach(item => {
        const k = keyFn(item);
        if (k != null && k !== '') map.set(String(k), item);
    });
    (primaryList || []).forEach(item => {
        const k = keyFn(item);
        if (k != null && k !== '') map.set(String(k), item);
    });
    return Array.from(map.values());
}

// Sayfa yüklendiğinde çalışacak fonksiyon
document.addEventListener('DOMContentLoaded', function() {
    checkAuthentication();
    setupEventListeners();
});

// Yenilemede aynı sayfada kalmak için son bölüm anahtarı
var STORAGE_KEY_LAST_SECTION = 'lastSection';

// Kimlik doğrulama kontrolü
function checkAuthentication() {
    var savedUser = localStorage.getItem('currentUser');
    if (savedUser) {
        currentUser = JSON.parse(savedUser);
        showAppSection();
        initializeApp().then(function() {
            restoreLastSection();
        }).catch(function() {
            restoreLastSection();
        });
    } else {
        showLoginSection();
    }
}

// Son kaldığı sayfayı geri yükle (yenilemede anasayfaya atmasın)
function restoreLastSection() {
    var lastSection = localStorage.getItem(STORAGE_KEY_LAST_SECTION);
    var validSections = ['dashboard', 'operations', 'reports', 'management', 'userManagement'];
    if (!lastSection || validSections.indexOf(lastSection) === -1) return;
    var canShow = lastSection === 'userManagement' ? canAccessUserManagement() : hasPermission(lastSection);
    if (!canShow) return;
    showSection(lastSection, true);
}

// Giriş bölümünü göster
function showLoginSection() {
    document.getElementById('loginSection').classList.remove('d-none');
    document.getElementById('appSection').classList.add('d-none');
}

// Uygulama bölümünü göster
function showAppSection() {
    document.getElementById('loginSection').classList.add('d-none');
    document.getElementById('appSection').classList.remove('d-none');
    
    if (currentUser) {
        document.getElementById('currentUserName').textContent = currentUser.full_name || currentUser.username;
        // Menü görünürlüğünü izinlere göre ayarla
        updateMenuVisibility();
    }
}

// Event listener'ları kur
function setupEventListeners() {
    // Login form
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        loginForm.addEventListener('submit', function(e) {
            e.preventDefault();
            login();
        });
    }

    // Şifre göster/gizle
    const togglePassword = document.getElementById('togglePassword');
    if (togglePassword) {
        togglePassword.addEventListener('click', function() {
            const passwordInput = document.getElementById('password');
            const type = passwordInput.getAttribute('type') === 'password' ? 'text' : 'password';
            passwordInput.setAttribute('type', type);
            this.innerHTML = type === 'password' ? '<i class="fas fa-eye"></i>' : '<i class="fas fa-eye-slash"></i>';
        });
    }

    // Barkod tarama için otomatik tarama (bekleme süresi: yazmayı bitirene kadar bekle)
    var QUICK_BARCODE_DEBOUNCE_MS = 1200;
    const quickBarcode = document.getElementById('quickBarcode');
    if (quickBarcode) {
        let barcodeTimer = null;
        
        quickBarcode.addEventListener('input', function() {
            clearQuickBarcodeResult();
            const barcode = this.value.trim();
            if (barcodeTimer) clearTimeout(barcodeTimer);
            if (barcode.length >= 3) {
                barcodeTimer = setTimeout(function() {
                    scanBarcode();
                }, QUICK_BARCODE_DEBOUNCE_MS);
            }
        });
        
        // Barkod makinesi Enter ile bitirir; anında tara, alanı hemen temizle
        quickBarcode.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                e.preventDefault();
                if (barcodeTimer) clearTimeout(barcodeTimer);
                var v = this.value.trim();
                this.value = '';
                if (v) scanBarcodeWithValue(v); else { clearQuickBarcodeResult(); alert('Lütfen barkod veya ürün adı girin.'); }
            }
        });
    }

    // Form değişiklikleri için listener'lar (işlem modalındaki barkod)
    const operationBarcode = document.getElementById('operationBarcode');
    if (operationBarcode) {
        let opBarcodeTimer = null;
        
        operationBarcode.addEventListener('input', function() {
            const barcode = this.value.trim();
            
            if (opBarcodeTimer) {
                clearTimeout(opBarcodeTimer);
            }
            
            // Barkod en az 3 karakter ise otomatik ürün bul (300ms bekle)
            if (barcode.length >= 3) {
                opBarcodeTimer = setTimeout(function() {
                    findProductByBarcode(barcode);
                }, 300);
            }
        });
        
        // Enter tuşu ile anında bul
        operationBarcode.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                e.preventDefault();
                if (opBarcodeTimer) {
                    clearTimeout(opBarcodeTimer);
                }
                findProductByBarcode(this.value.trim());
            }
        });
    }

    // İşlem tipi değiştiğinde hedef alanını güncelle
    const operationType = document.getElementById('operationType');
    if (operationType) {
        operationType.addEventListener('change', function() {
            updateTargetField(this.value);
        });
    }

    const operationTransferBarcode = document.getElementById('operationTransferBarcode');
    if (operationTransferBarcode) {
        operationTransferBarcode.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                e.preventDefault();
                addTransferLineByBarcode();
            }
        });
    }
    const orderBarcodeInput = document.getElementById('orderBarcodeInput');
    if (orderBarcodeInput) {
        orderBarcodeInput.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                e.preventDefault();
                addOrderLineByBarcode();
            }
        });
    }

    // Dashboard: Kritik Stok kartına çift tıklayınca kritik stoktaki ürünleri listele
    var criticalStockCard = document.getElementById('criticalStockCard');
    if (criticalStockCard) {
        criticalStockCard.addEventListener('dblclick', function() {
            showCriticalStockModal();
        });
    }

    // Sipariş tablosu: Düzelt butonu ve ürün hücresi tıklanınca/dokunulunca yanıp sönmeyi kapat (mobil uyumlu)
    var transferOrderBody = document.getElementById('operationTransferOrderBody');
    if (transferOrderBody) {
        function handleTransferRowTap(e) {
            var btn = e.target && e.target.closest && e.target.closest('.transfer-duzelt-btn');
            if (btn) {
                e.preventDefault();
                e.stopPropagation();
                var idx = btn.getAttribute('data-line-index');
                if (idx !== null && idx !== '') clearTransferRowBlink(parseInt(idx, 10));
                return;
            }
            var cell = e.target && e.target.closest && e.target.closest('.transfer-product-cell');
            if (cell) {
                var idx = cell.getAttribute('data-line-index');
                if (idx !== null && idx !== '') clearTransferRowBlink(parseInt(idx, 10));
            }
        }
        transferOrderBody.addEventListener('click', handleTransferRowTap);
        transferOrderBody.addEventListener('touchend', handleTransferRowTap, { passive: false });
    }

    // Mobilde navbar: menü linkine tıklanınca menü kapansın; sadece Yönetici (dropdown tetikleyici) tıklanınca kapanmasın
    var navbarCollapse = document.getElementById('navbarNav');
    if (navbarCollapse) {
        navbarCollapse.addEventListener('click', function(e) {
            var target = e.target.closest('.nav-link, .dropdown-item');
            if (!target || window.innerWidth >= 992) return;
            // Profilim, Kullanıcı Yönetimi, Çıkış Yap tıklanınca menü kapansın
            if (target.classList.contains('dropdown-item')) {
                var bsCollapse = bootstrap.Collapse.getInstance(navbarCollapse);
                if (bsCollapse) bsCollapse.hide();
                return;
            }
            // Sadece Yönetici (dropdown toggle) tıklanınca menü açık kalsın
            if (target.closest('.nav-item.dropdown')) return;
            var bsCollapse = bootstrap.Collapse.getInstance(navbarCollapse);
            if (bsCollapse) bsCollapse.hide();
        });
    }
}

// Demo kullanıcılar (API/veritabanı yokken veya hata durumunda giriş için)
var DEMO_USERS = [
    { id: 'demo-admin', username: 'admin', password: 'password', role: 'admin', status: 'active', full_name: 'Admin Kullanıcı' }
];

// İlk giriş admin/password kullanıldıktan sonra yönetici eklenince bu anahtar set edilir; admin artık giriş yapamaz
var STORAGE_KEY_INITIAL_ADMIN_REPLACED = 'initialAdminReplaced';

function findUserForLogin(username, password) {
    // if (username === 'admin' && localStorage.getItem(STORAGE_KEY_INITIAL_ADMIN_REPLACED) === 'true') {
    //     return null;
    // }
    var localUsers = JSON.parse(localStorage.getItem('users') || '[]');
    var fromLocal = localUsers.find(function(u) { return u.username === username && u.password === password; });
    if (fromLocal) return fromLocal;
    return DEMO_USERS.find(function(u) { return u.username === username && u.password === password; }) || null;
}

function finishLogin(user) {
    var nowIso = new Date().toISOString();
    user.last_login = nowIso;
    var storedUsers = JSON.parse(localStorage.getItem('users') || '[]');
    var idxStored = storedUsers.findIndex(function(u) { return u.username === user.username; });
    if (idxStored !== -1) {
        storedUsers[idxStored] = Object.assign({}, storedUsers[idxStored], { last_login: nowIso });
        localStorage.setItem('users', JSON.stringify(storedUsers));
    }
    currentUser = user;
    localStorage.setItem('currentUser', JSON.stringify(user));
    showAppSection();
    initializeApp();
}

// Login fonksiyonu
async function login() {
    var username = document.getElementById('username').value;
    var password = document.getElementById('password').value;

    if (!username || !password) {
        alert('Lütfen kullanıcı adı ve şifre girin.');
        return;
    }

    // Geçici çözüm: localStorage'daki engelleyici anahtarları temizle
    localStorage.removeItem(STORAGE_KEY_INITIAL_ADMIN_REPLACED);
    localStorage.removeItem('users');

    var user = null;

    // API kontrolü devre dışı, doğrudan yerel/demo kullanıcıları kullan
    user = findUserForLogin(username, password);

    /* try {
        // Önce API/veritabanından dene (dışarı taşındığında API yoksa veya 404 olursa güvenli düşer)
        var response = await fetch(getApiUrl('tables/Users'));
        if (response.ok) {
            var result = await response.json();
            if (result && result.data && Array.isArray(result.data) && result.data.length > 0) {
                user = result.data.find(function(u) { return u.username === username && u.password === password; });
                // if (user && user.username === 'admin' && localStorage.getItem(STORAGE_KEY_INITIAL_ADMIN_REPLACED) === 'true') {
                //     user = null;
                // }
            }
        }
    } catch (e) {
        console.warn('Giriş için API kullanılamadı, yerel/demo kullanıcılar denenecek:', e);
    }

    if (!user) {
        user = findUserForLogin(username, password);
    } */

    // Kullanıcı bulunduysa aktiflik kontrolü yap
    if (user) {
        // Status yoksa veya null ise 'active' kabul et (geriye dönük uyumluluk için)
        var userStatus = user.status || 'active';
        
        // Demo kullanıcı olsa bile pasifse giriş yapamaz
        if (userStatus !== 'active') {
            alert('Bu kullanıcı hesabı pasif durumda. Giriş yapamazsınız.');
            return;
        }
        
        finishLogin(user);
        
        // Giriş yaptıktan sonra yönetici ise bildirimleri kontrol et
        setTimeout(updateNotificationBadge, 1000);

        if (user.id) {
            try {
                await fetch(getApiUrl('tables/Users/' + user.id), {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ last_login: user.last_login })
                });
            } catch (e) {
                console.warn('Son giriş sunucuya yazılamadı (giriş yine de başarılı):', e);
            }
        }
    } else {
        alert('Geçersiz kullanıcı adı veya şifre.');
    }
}

// Çıkış yap
function logout() {
    if (confirm('Çıkış yapmak istediğinize emin misiniz?')) {
        currentUser = null;
        localStorage.removeItem('currentUser');
        showLoginSection();
        document.getElementById('loginForm').reset();
    }
}

// Uygulama başlatma
async function initializeApp() {
    try {
        await loadInitialData();
        updateDashboard();
        console.log('Uygulama başarıyla başlatıldı');
    } catch (error) {
        console.error('Uygulama başlatılamadı:', error);
        alert('Uygulama yüklenirken bir hata oluştu. Lütfen sayfayı yenileyin.');
    }
}

// Başlangıç verilerini yükle
async function loadInitialData() {
    try {
        const [productsData, warehousesData, customersData, movementsData, usersData] = await Promise.all([
            fetch(getApiUrl('tables/Products')).then(response => response.json()),
            fetch(getApiUrl('tables/Warehouses')).then(response => response.json()),
            fetch(getApiUrl('tables/Customers')).then(response => response.json()),
            fetch(getApiUrl('tables/StockMovements')).then(response => response.json()),
            fetch(getApiUrl('tables/Users')).then(response => response.json())
        ]);

        const localProducts = getLocalList('products');
        const localWarehouses = getLocalList('warehouses');
        const localCustomers = getLocalList('customers');

        const fetchedProducts = productsData.data || [];
        const fetchedWarehouses = warehousesData.data || [];
        const fetchedCustomers = customersData.data || [];

        // fetch boş dönerse yerel veriyi de gösterelim
        products = mergeByKey(fetchedProducts, localProducts, (p) => p?.barcode);
        warehouses = mergeByKey(fetchedWarehouses, localWarehouses, (w) => w?.name);
        customers = mergeByKey(fetchedCustomers, localCustomers, (c) => c?.name);

        // Varsayılan depoları garanti et
        try {
            await ensureDefaultWarehouses();
        } catch (e) {
            console.error('Varsayılan depolar oluşturulamadı:', e);
        }

        // Stok hareketleri için yerel kayıtları da dahil et
        const localMovements = getLocalList('stockMovements');
        const fetchedMovements = movementsData.data || [];
        stockMovements = mergeByKey(fetchedMovements, localMovements, (m) => m?.id);
        {
            const localUsers = JSON.parse(localStorage.getItem('users') || '[]');
            users = (usersData.data && usersData.data.length > 0) ? usersData.data : localUsers;
        }

        transferOrders = getLocalList('transferOrders');
        approvalRequests = getLocalList('approvalRequests');

        console.log('Veriler yüklendi:', {
            products: products.length,
            warehouses: warehouses.length,
            customers: customers.length,
            stockMovements: stockMovements.length,
            users: users.length,
            transferOrders: transferOrders.length,
            approvalRequests: approvalRequests.length
        });
        
        updateNotificationBadge();
    } catch (error) {
        console.error('Veriler yüklenirken hata:', error);
        // Varsayılan verilerle devam et (yerel kayıtlardan)
        products = getLocalList('products');
        warehouses = getLocalList('warehouses');
        customers = getLocalList('customers');
        stockMovements = getLocalList('stockMovements');
        users = JSON.parse(localStorage.getItem('users') || '[]');
        transferOrders = getLocalList('transferOrders');
        approvalRequests = getLocalList('approvalRequests');
    }
}

// Varsayılan depoları (E-Ticaret ve Merkez) oluştur/garanti et
async function ensureDefaultWarehouses() {
    try {
        const hasEcommerce = (warehouses || []).some(function(w) { return getWarehouseType(w?.name) === 'e-ticaret'; });
        const hasMerkez = (warehouses || []).some(function(w) { return getWarehouseType(w?.name) === 'merkez'; });
        if (!hasEcommerce) {
            await addNewWarehouse({
                name: 'E-Ticaret Deposu',
                location: 'Online',
                manager: 'Sistem'
            }, { silent: true });
        }
        if (!hasMerkez) {
            await addNewWarehouse({
                name: 'Merkez Deposu',
                location: 'Merkez',
                manager: 'Sistem'
            }, { silent: true });
        }
    } catch (e) {
        console.error('ensureDefaultWarehouses hatası:', e);
    }
}

// Bölüm göster/gizle (restoreMode: true ise event yokmuş gibi menü vurgusu ayarlanır)
function showSection(sectionName, restoreMode) {
    // İzin kontrolü (userManagement hariç - ayrı kontrol edilir)
    if (sectionName !== 'userManagement' && !hasPermission(sectionName)) {
        if (!restoreMode) alert('Bu sayfaya erişim yetkiniz bulunmamaktadır.');
        return;
    }
    
    // Nav link'leri güncelle
    document.querySelectorAll('.nav-link').forEach(function(link) { link.classList.remove('active'); });
    if (!restoreMode && event && event.target && event.target.classList.contains('nav-link')) {
        event.target.classList.add('active');
    } else {
        var activeLink = document.querySelector('.nav-link[href="#' + sectionName + '"]');
        if (activeLink) activeLink.classList.add('active');
        else if (sectionName === 'userManagement') {
            var umItem = document.getElementById('userManagementMenuItem');
            if (umItem) {
                var umLink = umItem.querySelector('a');
                if (umLink) umLink.classList.add('active');
            }
        }
    }

    // Bölümleri gizle/göster
    document.querySelectorAll('section').forEach(function(section) {
        section.classList.add('d-none');
    });
    var sectionEl = document.getElementById(sectionName);
    if (sectionEl) sectionEl.classList.remove('d-none');

    currentSection = sectionName;
    try { localStorage.setItem(STORAGE_KEY_LAST_SECTION, sectionName); } catch (e) {}

    // Bölüme özel güncellemeler
    switch (sectionName) {
        case 'dashboard':
            updateDashboard();
            break;
        case 'operations':
            updateOperationsView();
            break;
        case 'reports':
            updateReportsView();
            break;
        case 'pendingTransfers':
            updatePendingTransfersView();
            break;
        case 'management':
            updateManagementView();
            break;
        case 'userManagement':
            updateUserManagementView();
            break;
        case 'orders':
            updateOrdersView();
            break;
    }
}

// Dashboard güncelleme
function updateDashboard() {
    // İstatistikleri güncelle
    document.getElementById('totalProducts').textContent = products.length;
    document.getElementById('totalWarehouses').textContent = warehouses.length;
    
    // Bugünkü hareketler
    const today = new Date().toDateString();
    const todayMovements = stockMovements.filter(movement => 
        new Date(movement.movement_date).toDateString() === today
    ).length;
    document.getElementById('todayMovements').textContent = todayMovements;

    // Kritik stok (stok <= kritik seviye olan ürün sayısı)
    const criticalCount = products.filter(product => {
        const stock = calculateCurrentStock(product.barcode);
        return stock <= (product.critical_stock ?? 0);
    }).length;
    const criticalEl = document.getElementById('criticalStock');
    if (criticalEl) criticalEl.textContent = criticalCount;

    // Son hareketleri göster
    displayRecentMovements();
}

// Tüm ürünlerin stok durumunu göster (Dashboard'dan Toplam Ürün kartına tıklanınca)
function showAllProductsStockModal() {
    var warehouseSelect = document.getElementById('allProductsStockWarehouse');
    if (warehouseSelect) {
        warehouseSelect.innerHTML = '<option value="">Tüm Depolar</option>';
        warehouses.forEach(function(w) {
            var opt = document.createElement('option');
            opt.value = w.name;
            opt.textContent = w.name;
            warehouseSelect.appendChild(opt);
        });
    }
    renderAllProductsStockModal();
    var modal = new bootstrap.Modal(document.getElementById('allProductsStockModal'));
    modal.show();
}

function renderAllProductsStockModal() {
    var tbody = document.getElementById('allProductsStockTableBody');
    if (!tbody) return;
    var searchEl = document.getElementById('allProductsStockSearch');
    var warehouseEl = document.getElementById('allProductsStockWarehouse');
    var searchTerm = (searchEl && searchEl.value.trim()) ? normalizeTextForSearch(searchEl.value.trim()) : '';
    var selectedWarehouse = (warehouseEl && warehouseEl.value) ? warehouseEl.value : '';
    var filtered = products.filter(function(p) {
        if (searchTerm) {
            var name = normalizeTextForSearch(p.name || '');
            var barcode = String(p.barcode || '').toLowerCase();
            if (!name.includes(searchTerm) && !barcode.includes(searchTerm)) return false;
        }
        return true;
    });
    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">Aramaya uygun ürün bulunamadı.</td></tr>';
        return;
    }
    var esc = function(s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
    tbody.innerHTML = filtered.map(function(p) {
        var stock = selectedWarehouse ? calculateStockInWarehouse(p.barcode, selectedWarehouse) : calculateCurrentStock(p.barcode);
        var critical = p.critical_stock || 0;
        var statusBadge = '';
        var isCritical = stock <= critical && critical > 0;
        
        if (isCritical) {
            statusBadge = '<span class="badge bg-danger">Kritik</span>';
        } else if (stock === 0) {
            statusBadge = '<span class="badge bg-secondary">Stok Yok</span>';
        } else {
            statusBadge = '<span class="badge bg-success">Normal</span>';
        }
        
        var rowClass = isCritical ? ' class="critical-stock-row"' : '';
        
        return '<tr' + rowClass + '>' +
            '<td><strong>' + esc(p.name || '') + '</strong>' + (isCritical ? ' <span class="badge bg-danger ms-1 small">!</span>' : '') + '</td>' +
            '<td><code>' + esc(p.barcode || '') + '</code></td>' +
            '<td>' + esc(p.category || 'Diğer') + '</td>' +
            '<td>' + esc(p.unit || 'Adet') + '</td>' +
            '<td class="text-end"><strong>' + stock + '</strong></td>' +
            '<td class="text-end">' + critical + '</td>' +
            '<td>' + statusBadge + '</td>' +
            '</tr>';
    }).join('');
}

// Bugünkü hareketleri göster (Dashboard'dan Bugünkü Hareket kartına tıklanınca)
function showTodayMovementsModal() {
    var warehouseSelect = document.getElementById('todayMovementsWarehouse');
    if (warehouseSelect) {
        warehouseSelect.innerHTML = '<option value="">Tüm Depolar</option>';
        warehouses.forEach(function(w) {
            var opt = document.createElement('option');
            opt.value = w.name;
            opt.textContent = w.name;
            warehouseSelect.appendChild(opt);
        });
    }
    renderTodayMovementsModal();
    var modal = new bootstrap.Modal(document.getElementById('todayMovementsModal'));
    modal.show();
}

function renderTodayMovementsModal() {
    var tbody = document.getElementById('todayMovementsTableBody');
    if (!tbody) return;
    var searchEl = document.getElementById('todayMovementsSearch');
    var typeEl = document.getElementById('todayMovementsType');
    var warehouseEl = document.getElementById('todayMovementsWarehouse');
    var searchTerm = (searchEl && searchEl.value.trim()) ? normalizeTextForSearch(searchEl.value.trim()) : '';
    var selectedType = (typeEl && typeEl.value) ? typeEl.value : '';
    var selectedWarehouse = (warehouseEl && warehouseEl.value) ? warehouseEl.value : '';
    var today = new Date().toDateString();
    var filtered = stockMovements.filter(function(m) {
        var mDate = new Date(m.movement_date).toDateString();
        if (mDate !== today) return false;
        if (selectedType && m.movement_type !== selectedType) return false;
        if (selectedWarehouse && m.source_warehouse !== selectedWarehouse && m.target_warehouse !== selectedWarehouse) return false;
        if (searchTerm) {
            var product = products.find(function(p) { return p.barcode === m.product_barcode; });
            var name = product ? normalizeTextForSearch(product.name || '') : '';
            var barcode = String(m.product_barcode || '').toLowerCase();
            if (!name.includes(searchTerm) && !barcode.includes(searchTerm)) return false;
        }
        return true;
    }).sort(function(a, b) {
        return new Date(b.movement_date) - new Date(a.movement_date);
    });
    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">Bugün için hareket bulunamadı.</td></tr>';
        return;
    }
    var esc = function(s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
    tbody.innerHTML = filtered.map(function(m) {
        var product = products.find(function(p) { return p.barcode === m.product_barcode; });
        var user = users.find(function(u) { return String(u.id) === String(m.created_by) || String(u.username) === String(m.created_by); });
        var userName = user ? (user.full_name || user.username) : 'Bilinmeyen';
        var mDate = new Date(m.movement_date);
        var timeStr = mDate.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
        var badgeColor = '';
        if (m.movement_type === 'Stok Girişi' || m.movement_type === 'Giriş') badgeColor = 'success';
        else if (m.movement_type === 'Depo Transferi' || m.movement_type === 'Sevk') badgeColor = 'warning';
        else if (m.movement_type === 'Müşteri Çıkışı' || m.movement_type === 'Çıkış') badgeColor = 'danger';
        else badgeColor = 'secondary';
        var transferBadge = (m.movement_type === 'Depo Transferi' || m.movement_type === 'Sevk') && m.transfer_status === 'pending' ? ' <span class="badge bg-secondary">Beklemede</span>' : '';
        return '<tr>' +
            '<td><span class="badge bg-' + badgeColor + '">' + esc(m.movement_type) + '</span>' + transferBadge + '</td>' +
            '<td>' + esc(product ? product.name : 'Bilinmeyen Ürün') + ' <small class="text-muted">(' + esc(m.product_barcode) + ')</small></td>' +
            '<td><strong>' + (m.quantity || 0) + '</strong> ' + esc(product ? product.unit : 'adet') + '</td>' +
            '<td>' + esc(m.source_warehouse || '-') + '</td>' +
            '<td>' + esc(m.target_warehouse || '-') + '</td>' +
            '<td>' + timeStr + '</td>' +
            '<td><small><i class="fas fa-user-circle me-1 text-primary"></i>' + esc(userName) + '</small></td>' +
            '</tr>';
    }).join('');
}

// Kritik stoktaki ürünleri listele (stok <= kritik seviye)
function getCriticalStockProducts() {
    return products.filter(function(product) {
        const stock = calculateCurrentStock(product.barcode);
        return stock <= (product.critical_stock ?? 0);
    }).map(function(product) {
        return {
            product: product,
            stock: calculateCurrentStock(product.barcode)
        };
    });
}

function showCriticalStockModal() {
    var list = getCriticalStockProducts();
    var tbody = document.getElementById('criticalStockModalBody');
    var emptyEl = document.getElementById('criticalStockModalEmpty');
    if (!tbody) return;
    if (emptyEl) emptyEl.classList.add('d-none');
    if (list.length === 0) {
        tbody.innerHTML = '';
        if (emptyEl) emptyEl.classList.remove('d-none');
    } else {
        var esc = function(s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
        tbody.innerHTML = list.map(function(item) {
            var p = item.product;
            var stock = item.stock;
            var critical = p.critical_stock ?? 0;
            var unit = p.unit || 'Adet';
            return '<tr><td>' + esc(p.name) + '</td><td>' + esc(p.barcode) + '</td><td>' + stock + '</td><td>' + critical + '</td><td>' + esc(unit) + '</td></tr>';
        }).join('');
    }
    var modalEl = document.getElementById('criticalStockModal');
    if (modalEl) {
        var modal = new bootstrap.Modal(modalEl);
        modal.show();
    }
}

// Son hareketleri göster
function displayRecentMovements() {
    const recentContainer = document.getElementById('recentMovements');
    if (!recentContainer) return;

    // Son 5 hareketi al
    const recentMovements = [...stockMovements]
        .sort((a, b) => new Date(b.movement_date) - new Date(a.movement_date))
        .slice(0, 5);

    if (recentMovements.length === 0) {
        recentContainer.innerHTML = '<div class="text-muted text-center">Henüz hareket bulunmuyor</div>';
        return;
    }

    recentContainer.innerHTML = recentMovements.map(movement => {
        const product = products.find(p => p.barcode === movement.product_barcode);
        const sourceWarehouse = warehouses.find(w => w.name === movement.source_warehouse);
        const targetWarehouse = warehouses.find(w => w.name === movement.target_warehouse) || 
                                customers.find(c => c.name === movement.target_warehouse);
        const user = users.find(u => u.id === movement.created_by) || 
                    { full_name: 'Bilinmeyen Kullanıcı', username: 'unknown' };

        const movementIcon = {
            'Stok Girişi': 'fa-arrow-down text-success',
            'Depo Transferi': 'fa-truck text-warning',
            'Müşteri Çıkışı': 'fa-arrow-up text-danger',
            // Eski kayıtlar için geriye uyumluluk
            'Giriş': 'fa-arrow-down text-success',
            'Sevk': 'fa-truck text-warning',
            'Çıkış': 'fa-arrow-up text-danger'
        }[movement.movement_type] || 'fa-exchange-alt text-secondary';

        return `
            <div class="list-group-item">
                <div class="d-flex justify-content-between align-items-start">
                    <div class="flex-grow-1">
                        <div class="d-flex align-items-center mb-1">
                            <i class="fas ${movementIcon} me-2"></i>
                            <strong>${movement.movement_type}</strong> - ${product?.name || 'Bilinmeyen Ürün'}
                        </div>
                        <small class="text-muted d-block">
                            ${movement.quantity} ${product?.unit || 'adet'} - 
                            ${movement.source_warehouse} → ${movement.target_warehouse}
                        </small>
                        <small class="text-info">
                            <i class="fas fa-user me-1"></i>${user.full_name || user.username}
                        </small>
                    </div>
                    <small class="text-muted">
                        ${new Date(movement.movement_date).toLocaleDateString()}
                    </small>
                </div>
            </div>
        `;
    }).join('');
}

// Hızlı barkod sonuç alanını temizle (yeni taramada eski ürünü silmek için)
function clearQuickBarcodeResult() {
    const el = document.getElementById('barcodeResult');
    if (el) {
        el.classList.add('d-none');
        el.className = 'alert alert-info d-none';
        el.innerHTML = '';
    }
}

// Barkod tarama (inputtan oku, alanı temizle, işle)
function scanBarcode() {
    const barcodeInput = document.getElementById('quickBarcode');
    const searchText = (barcodeInput && barcodeInput.value) ? barcodeInput.value.trim() : '';
    if (barcodeInput) barcodeInput.value = '';
    if (!searchText) {
        clearQuickBarcodeResult();
        alert('Lütfen barkod veya ürün adı girin.');
        return;
    }
    scanBarcodeWithValue(searchText);
}

async function scanBarcodeWithValue(searchText) {
    try {
        const barcodeResult = document.getElementById('barcodeResult');
        if (!barcodeResult) return;
        // Her taramada sadece bu sonucu göster; önceki içeriği tamamen değiştir
        barcodeResult.innerHTML = '';
        barcodeResult.classList.remove('d-none');
        const term = normalizeTextForSearch(searchText);

        // Önce tam barkod eşleşmesi (barkod makinesi tam barkod gönderir)
        const barcodeProduct = products.find(p => p.barcode === searchText);
        // Sonra ürün adı içinde arama (kısmi)
        const nameMatches = products.filter(p => normalizeTextForSearch(p.name).includes(term));
        
        if (barcodeProduct) {
            const totalStock = calculateCurrentStock(barcodeProduct.barcode);
            
            // Tüm depoların stoklarını hesapla (hareketlerde geçen tüm depolar dahil)
            let stockDetailsHtml = '';
            const warehouseStocks = [];
            const processedWarehouses = new Set();

            // 1. Önce sistemdeki tanımlı depoları kontrol et
            warehouses.forEach(w => {
                const stock = calculateStockInWarehouse(barcodeProduct.barcode, w.name);
                if (stock > 0) {
                    warehouseStocks.push({ name: w.name, stock: stock });
                }
                processedWarehouses.add(normalizeWarehouseName(w.name));
            });

            // 2. Hareketlerde geçen ama sistemde tanımlı olmayan depoları kontrol et
            stockMovements.forEach(m => {
                const whNames = [m.source_warehouse, m.target_warehouse];
                whNames.forEach(whName => {
                    if (whName && !processedWarehouses.has(normalizeWarehouseName(whName))) {
                        const stock = calculateStockInWarehouse(barcodeProduct.barcode, whName);
                        if (stock > 0) {
                            warehouseStocks.push({ name: whName + " (Tanımsız)", stock: stock });
                        }
                        processedWarehouses.add(normalizeWarehouseName(whName));
                    }
                });
            });

            if (warehouseStocks.length === 0 && totalStock > 0) {
                stockDetailsHtml = `<span class="badge bg-secondary me-2">Bilinmeyen Depo: ${totalStock} ${barcodeProduct.unit}</span>`;
            } else {
                stockDetailsHtml = warehouseStocks.map(ws => {
                    const type = getWarehouseType(ws.name);
                    const badgeClass = type === 'e-ticaret' ? 'bg-primary' : (type === 'merkez' ? 'bg-info' : 'bg-secondary');
                    return `<span class="badge ${badgeClass} me-2">${ws.name}: ${ws.stock} ${barcodeProduct.unit}</span>`;
                }).join('');
            }

            const isCritical = totalStock <= (barcodeProduct.critical_stock || 0);
            const criticalClass = isCritical ? ' critical-stock-alert' : '';

            barcodeResult.className = 'alert alert-success' + criticalClass;
            barcodeResult.innerHTML = `
                <strong>${barcodeProduct.name}</strong>${isCritical ? ' <span class="badge bg-danger">KRİTİK STOK!</span>' : ''}<br>
                Barkod: ${barcodeProduct.barcode}<br>
                Kategori: ${barcodeProduct.category}<br>
                <hr class="my-2">
                <strong>Stok Durumu:</strong><br>
                <div class="mt-2">
                    ${stockDetailsHtml}
                    <span class="badge bg-dark">Toplam: ${totalStock} ${barcodeProduct.unit}</span>
                </div>
                <hr class="my-2">
                Kritik Seviye: ${barcodeProduct.critical_stock} ${barcodeProduct.unit}
            `;
            barcodeResult.classList.remove('d-none');
        } else if (nameMatches.length > 0) {
            // Ürün adı/ici arama sonucu
            const maxShow = 10;
            const itemsHtml = nameMatches.slice(0, maxShow).map(p => {
                const totalStock = calculateCurrentStock(p.barcode);
                
                let stockDetailsHtml = '';
                const warehouseStocks = [];
                const processedWh = new Set();
                
                warehouses.forEach(w => {
                    const stock = calculateStockInWarehouse(p.barcode, w.name);
                    if (stock > 0) {
                        warehouseStocks.push({ name: w.name, stock: stock });
                    }
                    processedWh.add(normalizeWarehouseName(w.name));
                });

                stockMovements.forEach(m => {
                    if (m.product_barcode === p.barcode) {
                        const names = [m.source_warehouse, m.target_warehouse];
                        names.forEach(whName => {
                            if (whName && !processedWh.has(normalizeWarehouseName(whName))) {
                                const stock = calculateStockInWarehouse(p.barcode, whName);
                                if (stock > 0) {
                                    warehouseStocks.push({ name: whName + " (Tanımsız)", stock: stock });
                                }
                                processedWh.add(normalizeWarehouseName(whName));
                            }
                        });
                    }
                });

                if (warehouseStocks.length === 0 && totalStock > 0) {
                    stockDetailsHtml = `<span class="badge bg-secondary me-1">Diğer: ${totalStock}</span>`;
                } else {
                    stockDetailsHtml = warehouseStocks.map(ws => {
                        const type = getWarehouseType(ws.name);
                        const badgeClass = type === 'e-ticaret' ? 'bg-primary' : (type === 'merkez' ? 'bg-info' : 'bg-secondary');
                        return `<span class="badge ${badgeClass} me-1">${ws.name}: ${ws.stock}</span>`;
                    }).join('');
                }

                const isCritical = totalStock <= (p.critical_stock || 0);
                const criticalClass = isCritical ? ' critical-stock-row' : '';

                return `
                    <li class="list-group-item d-flex justify-content-between align-items-start${criticalClass}">
                        <div class="w-100">
                            <strong>${p.name}</strong>${isCritical ? ' <span class="badge bg-danger ms-1">KRİTİK</span>' : ''}<br>
                            <small class="text-muted">Barkod: ${p.barcode} | Kategori: ${p.category || '-'}</small><br>
                            <div class="mt-1">
                                <small class="text-muted">
                                    ${stockDetailsHtml}
                                    <span class="badge bg-dark">Toplam: ${totalStock}</span>
                                    ${p.unit ? ' ' + p.unit : ' adet'}
                                </small>
                            </div>
                        </div>
                    </li>
                `;
            }).join('');

            const extraCount = nameMatches.length - maxShow;

            barcodeResult.className = 'alert alert-info';
            barcodeResult.innerHTML = `
                <strong>Arama Sonuçları</strong><br>
                Aranan ifade: "<span class="text-primary">${searchText}</span>"<br>
                <ul class="list-group mt-2 mb-2">
                    ${itemsHtml}
                </ul>
                ${extraCount > 0 ? `<small class="text-muted">+ ${extraCount} adet daha sonuç var, lütfen barkodu daraltın.</small><br>` : ''}
                <small class="text-muted">Not: Tam barkodu yazarsanız ürün detayını birebir görürsünüz.</small>
            `;
            barcodeResult.classList.remove('d-none');
        } else {
            barcodeResult.className = 'alert alert-warning';
            barcodeResult.innerHTML = `
                <strong>Ürün Bulunamadı</strong><br>
                Aranan: ${searchText}<br>
                Bu barkodla veya isimle kayıtlı ürün bulunamadı.<br>
                <button type="button" class="btn btn-sm btn-primary mt-2" id="btnQuickAddProduct">
                    <i class="fas fa-plus me-1"></i>Bu barkodla hızlı ürün ekle
                </button>
            `;
            barcodeResult.classList.remove('d-none');
            const btn = document.getElementById('btnQuickAddProduct');
            if (btn) {
                btn.onclick = function() {
                    quickAddProductByBarcode(searchText);
                };
            }
        }
    } catch (error) {
        console.error('Barkod tarama hatası:', error);
        alert('Barkod tarama sırasında bir hata oluştu.');
    }
}

// Hızlı ürün ekleme (sadece barkod üzerinden)
async function quickAddProductByBarcode(barcode) {
    if (!currentUser) {
        alert('Lütfen önce giriş yapın.');
        return;
    }
    if (!barcode) {
        barcode = prompt('Ürün barkodunu girin:') || '';
        barcode = barcode.trim();
        if (!barcode) {
            alert('Barkod boş olamaz.');
            return;
        }
    }

    // Aynı barkod zaten varsa uyar
    var existing = products.find(function(p) { return p.barcode === barcode; });
    if (existing) {
        alert('Bu barkoda sahip bir ürün zaten mevcut: ' + (existing.name || ''));
        return;
    }

    var name = prompt('Ürün adı:', '');
    if (!name || !name.trim()) {
        alert('Ürün adı zorunludur.');
        return;
    }
    name = name.trim();

    var category = prompt('Kategori (boş bırakılabilir):', '') || '';
    category = category.trim() || 'Diğer';

    var unit = prompt('Birim (örn: Adet, Kutu):', 'Adet') || 'Adet';
    unit = unit.trim() || 'Adet';

    var criticalInput = prompt('Kritik stok seviyesi:', '10') || '10';
    var critical = parseInt(criticalInput, 10);
    if (isNaN(critical) || critical < 0) critical = 10;

    var productData = {
        barcode: barcode,
        name: name,
        category: category,
        unit: unit,
        critical_stock: critical
    };

    try {
        var res = await addNewProduct(productData);
        if (res && res.ok) {
            // Hızlı barkod panelini de güncelle
            const barcodeInput = document.getElementById('quickBarcode');
            if (barcodeInput) barcodeInput.value = barcode;
            // Yeni ürünü hemen göstermek için tekrar tara
            scanBarcode();
        }
    } catch (e) {
        console.error('Hızlı ürün ekleme hatası:', e);
        alert('Hızlı ürün ekleme sırasında bir hata oluştu.');
    }
}

// Barkodla ürün bul
function findProductByBarcode(barcode) {
    const product = products.find(p => p.barcode === barcode);
    if (product) {
        document.getElementById('operationProduct').value = product.barcode;
    }
}

// Barkod tarama (modal için)
function scanBarcodeModal() {
    // Kamera erişimi gerektirir - tarayıcı desteği gerekli
    if ('mediaDevices' in navigator && 'getUserMedia' in navigator.mediaDevices) {
        // Basit barkod girişi için prompt kullanalım
        const barcode = prompt('Barkod numarasını girin veya kamerayı kullanın:');
        if (barcode) {
            document.getElementById('operationBarcode').value = barcode;
            findProductByBarcode(barcode);
        }
    } else {
        const barcode = prompt('Barkod numarasını girin:');
        if (barcode) {
            document.getElementById('operationBarcode').value = barcode;
            findProductByBarcode(barcode);
        }
    }
}

// Mevcut kullanıcı verilen deponun sorumlusu mu?
function isCurrentUserManagerOfWarehouse(warehouseName) {
    if (!currentUser || !warehouseName) return false;
    var normalizedWarehouse = String(warehouseName || '').trim();
    var wh = warehouses.find(function(w) { return w.name === normalizedWarehouse; });
    if (!wh || !wh.manager) return false;
    
    var managers = String(wh.manager).split(',').map(m => m.trim().toLowerCase());
    var userName = (currentUser.full_name || currentUser.username || '').trim().toLowerCase();
    var userLogin = (currentUser.username || '').toLowerCase();
    var userFull = (currentUser.full_name || '').toLowerCase();
    
    return managers.some(m => m === userName || m === userLogin || m === userFull);
}

function normalizeTurkishChars(str) {
    if (!str) return '';
    return String(str)
        .replace(/i̇/g, 'i')
        .replace(/İ/g, 'i')
        .replace(/ı/g, 'i')
        .replace(/I/g, 'i')
        .replace(/ğ/g, 'g')
        .replace(/Ğ/g, 'g')
        .replace(/ü/g, 'u')
        .replace(/Ü/g, 'u')
        .replace(/ş/g, 's')
        .replace(/Ş/g, 's')
        .replace(/ö/g, 'o')
        .replace(/Ö/g, 'o')
        .replace(/ç/g, 'c')
        .replace(/Ç/g, 'c')
        .toLowerCase();
}

// Depo adlarını normalize et (karşılaştırma için)
function normalizeWarehouseName(name) {
    if (!name) return '';
    return normalizeTurkishChars(String(name).trim());
}

// Belirli depodaki stok (transfer kabul edilince hedef depoya eklenir)
function calculateStockInWarehouse(productBarcode, warehouseName) {
    const bCode = String(productBarcode);
    var movements = stockMovements.filter(function(m) { return String(m.product_barcode) === bCode; });
    var total = 0;
    var normalizedWarehouseName = normalizeWarehouseName(warehouseName);
    movements.forEach(function(movement) {
        var mType = movement.movement_type;
        var qty = movement.quantity || 0;
        var transferAccepted = movement.transfer_status !== 'pending';
        if (mType === 'Stok Girişi' || mType === 'Giriş') {
            if (normalizeWarehouseName(movement.target_warehouse) === normalizedWarehouseName) total += qty;
        } else if (mType === 'Müşteri Çıkışı' || mType === 'Çıkış') {
            if (normalizeWarehouseName(movement.source_warehouse) === normalizedWarehouseName) total -= qty;
        } else if (mType === 'Depo Transferi' || mType === 'Sevk') {
            if (normalizeWarehouseName(movement.source_warehouse) === normalizedWarehouseName) total -= qty;
            if (transferAccepted && normalizeWarehouseName(movement.target_warehouse) === normalizedWarehouseName) total += qty;
        }
    });
    return Math.max(0, total);
}

// Mevcut stok hesaplama (tüm depoların toplamı; transfer kabul edilmeyenler hedef depoya sayılmaz)
function calculateCurrentStock(productBarcode) {
    const bCode = String(productBarcode);
    var total = 0;
    var warehouseNames = {};
    stockMovements.forEach(function(m) {
        if (m.source_warehouse) warehouseNames[m.source_warehouse] = true;
        if (m.target_warehouse) warehouseNames[m.target_warehouse] = true;
    });
    warehouses.forEach(function(w) { warehouseNames[w.name] = true; });
    Object.keys(warehouseNames).forEach(function(wn) {
        total += calculateStockInWarehouse(bCode, wn);
    });
    return total;
}

// Depo tipini belirle (e-ticaret veya merkez)
function getWarehouseType(warehouseName) {
    if (!warehouseName) return 'diğer';
    const name = normalizeTurkishChars(String(warehouseName).toLowerCase());
    if (name.includes('e-ticaret') || name.includes('eticaret') || name.includes('ecommerce') || name.includes('e ticaret') || name.includes('online')) {
        return 'e-ticaret';
    }
    if (name.includes('merkez') || name.includes('ana depo') || name.includes('depo1') || name.includes('merkez depo')) {
        return 'merkez';
    }
    return 'diğer';
}

// E-ticaret ve merkez stoklarını ayrı hesapla
function calculateStockByType(productBarcode, type) {
    const bCode = String(productBarcode);
    var total = 0;
    var warehouseNames = {};
    // Önce sistemdeki depo adlarını ekle
    warehouses.forEach(function(w) {
        if (getWarehouseType(w.name) === type) {
            warehouseNames[w.name] = true;
        }
    });
    // Sonra hareketlerdeki depo adlarını kontrol et ve tip eşleşiyorsa ekle
    // Hareketlerdeki depo adlarını sistemdeki depo adlarıyla eşleştir
    stockMovements.forEach(function(m) {
        var sourceWh = m.source_warehouse;
        var targetWh = m.target_warehouse;
        
        // Kaynak depo için sistemdeki eşleşen depo adını bul
        if (sourceWh && getWarehouseType(sourceWh) === type) {
            // Önce tam eşleşme kontrolü
            var matchedWarehouse = warehouses.find(function(w) {
                return normalizeWarehouseName(w.name) === normalizeWarehouseName(sourceWh);
            });
            if (matchedWarehouse) {
                warehouseNames[matchedWarehouse.name] = true;
            } else {
                // Tam eşleşme yoksa, hareketlerdeki depo adını direkt kullan
                warehouseNames[sourceWh] = true;
            }
        }
        
        // Hedef depo için sistemdeki eşleşen depo adını bul
        if (targetWh && getWarehouseType(targetWh) === type) {
            // Önce tam eşleşme kontrolü
            var matchedWarehouse = warehouses.find(function(w) {
                return normalizeWarehouseName(w.name) === normalizeWarehouseName(targetWh);
            });
            if (matchedWarehouse) {
                warehouseNames[matchedWarehouse.name] = true;
            } else {
                // Tam eşleşme yoksa, hareketlerdeki depo adını direkt kullan
                warehouseNames[targetWh] = true;
            }
        }
    });
    // Her depo adı için stok hesapla
    Object.keys(warehouseNames).forEach(function(wn) {
        total += calculateStockInWarehouse(bCode, wn);
    });
    return total;
}

// İşlem modalı göster
function showOperationModal(operationType) {
    if (!currentUser) {
        alert('Lütfen giriş yapın.');
        return;
    }

    // Önce formu temizle
    document.getElementById('operationForm').reset();

    transferOrderLines = [];

    // Sonra işlem tipini ayarla (reset'ten sonra olmalı)
    document.getElementById('operationType').value = operationType;
    document.getElementById('operationModalTitle').textContent = `${operationType} İşlemi`;

    // Hedef alan etiketini güncelle
    updateTargetField(operationType);

    const transferWrap = document.getElementById('operationTransferOrderWrap');
    const singleRow = document.getElementById('operationSingleProductRow');
    const firstRow = document.getElementById('operationFirstRow');
    var useOrderMode = operationType === 'Depo Transferi' || operationType === 'Stok Girişi' || operationType === 'Müşteri Çıkışı';
    if (useOrderMode) {
        if (firstRow) firstRow.classList.add('d-none');
        if (transferWrap) transferWrap.classList.remove('d-none');
        if (singleRow) singleRow.classList.add('d-none');
        renderTransferOrderTable();
        setTimeout(function() {
            const tb = document.getElementById('operationTransferBarcode');
            if (tb) tb.focus();
        }, 300);
    } else {
        if (firstRow) firstRow.classList.remove('d-none');
        if (transferWrap) transferWrap.classList.add('d-none');
        if (singleRow) singleRow.classList.remove('d-none');
    }

    // Select option'ları doldur
    populateSelectOptions();

    // Koli/Adet hesaplama event listener'larını ekle
    setupOperationQtySync();

    // Modalı göster
    const modal = new bootstrap.Modal(document.getElementById('operationModal'));
    modal.show();
}

// Koli ve Adet girişlerini senkronize et
function setupOperationQtySync() {
    const qtyInput = document.getElementById('operationQuantity');
    const boxInput = document.getElementById('operationBoxQuantity');
    const productSelect = document.getElementById('operationProduct');
    const boxInfo = document.getElementById('operationBoxInfo');

    if (!qtyInput || !boxInput || !productSelect) return;

    const updateSync = function(source) {
        const barcode = productSelect.value;
        if (!barcode) return;
        const p = products.find(x => x.barcode === barcode);
        const piecesPerBox = (p && p.pieces_per_box) ? p.pieces_per_box : 1;
        
        if (boxInfo) boxInfo.textContent = `1 Koli = ${piecesPerBox} Adet`;

        if (source === 'adet') {
            const adet = parseFloat(qtyInput.value) || 0;
            let koli = (adet / piecesPerBox).toFixed(2);
            if (koli.endsWith('.00')) koli = parseInt(koli, 10);
            boxInput.value = koli;
        } else if (source === 'koli') {
            const koli = parseFloat(boxInput.value) || 0;
            qtyInput.value = Math.round(koli * piecesPerBox);
        } else if (source === 'product') {
            // Ürün değiştiğinde mevcut adedi koliye çevir
            const adet = parseFloat(qtyInput.value) || 0;
            let koli = (adet / piecesPerBox).toFixed(2);
            if (koli.endsWith('.00')) koli = parseInt(koli, 10);
            boxInput.value = koli;
        }
    };

    qtyInput.oninput = () => updateSync('adet');
    boxInput.oninput = () => updateSync('koli');
    productSelect.onchange = () => updateSync('product');
    
    // İlk açılışta temizle veya güncelle
    if (boxInfo) boxInfo.textContent = '1 Koli = - Adet';
}

function addTransferLineByBarcode() {
    const input = document.getElementById('operationTransferBarcode');
    const barcode = input ? input.value.trim() : '';
    if (!barcode) return;
    const product = products.find(function(p) { return p.barcode === barcode; });
    if (!product) {
        alert('Bu barkoda ait ürün bulunamadı.');
        return;
    }
    var existingIdx = -1;
    for (var i = 0; i < transferOrderLines.length; i++) {
        if (transferOrderLines[i].barcode === barcode) {
            existingIdx = i;
            break;
        }
    }
    if (existingIdx >= 0) {
        transferOrderLines.forEach(function(line) { line.blink = false; });
        transferOrderLines[existingIdx].blink = true;
        if (input) input.value = '';
        renderTransferOrderTable();
        if (input) input.focus();
        return;
    }
    transferOrderLines.push({ barcode: product.barcode, name: product.name || product.barcode, quantity: 1, blink: false });
    if (input) input.value = '';
    renderTransferOrderTable();
    if (input) input.focus();
}

function clearTransferRowBlink(index) {
    if (index >= 0 && index < transferOrderLines.length) {
        transferOrderLines[index].blink = false;
        renderTransferOrderTable();
    }
}

function removeTransferLine(index) {
    transferOrderLines.splice(index, 1);
    renderTransferOrderTable();
}

function renderTransferOrderTable() {
    const tbody = document.getElementById('operationTransferOrderBody');
    if (!tbody) return;
    if (transferOrderLines.length === 0) {
        tbody.innerHTML = '<tr><td colspan="3" class="text-center text-muted">Barkod okuyarak ürün ekleyin</td></tr>';
        return;
    }
    const esc = function(s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
    tbody.innerHTML = transferOrderLines.map(function(line, i) {
        var p = products.find(function(x) { return x.barcode === line.barcode; });
        var piecesPerBox = (p && p.pieces_per_box) ? p.pieces_per_box : 1;
        var boxQty = (line.quantity / piecesPerBox).toFixed(2);
        if (boxQty.endsWith('.00')) boxQty = parseInt(boxQty, 10);
        
        var blinkClass = line.blink ? ' transfer-row-blink' : '';
        var blinkHint = line.blink ? ' <span class="transfer-blink-hint">(Bu barkod zaten listede)</span>' : '';
        var duzeltBtn = line.blink ? ' <button type="button" class="btn btn-sm btn-warning transfer-duzelt-btn" data-line-index="' + i + '">Düzelt</button>' : '';
        var productCell = '<td class="align-middle transfer-product-cell' + blinkClass + '" data-line-index="' + i + '">' +
            '<span class="transfer-product-name">' + esc(line.name) + '</span> <small class="text-muted">(' + esc(line.barcode) + ')</small>' + blinkHint + duzeltBtn + '</td>';
        return '<tr class="transfer-order-row' + (line.blink ? ' transfer-row-blink' : '') + '" data-line-index="' + i + '">' +
            productCell +
            '<td class="align-middle transfer-qty-cell" data-line-index="' + i + '" onclick="editTransferLineQty(' + i + ', \'adet\')">' +
                '<span class="badge bg-light text-dark px-2 py-2 transfer-qty-display">' + (line.quantity || 1) + '</span>' +
            '</td>' +
            '<td class="align-middle transfer-box-cell" data-line-index="' + i + '" onclick="editTransferLineQty(' + i + ', \'koli\')">' +
                '<span class="badge bg-info text-white px-2 py-2">' + boxQty + '</span>' +
            '</td>' +
            '<td class="align-middle text-center"><button type="button" class="btn btn-sm btn-outline-danger" onclick="event.stopPropagation(); removeTransferLine(' + i + ')" title="Satırı kaldır"><i class="fas fa-times"></i></button></td>' +
            '</tr>';
    }).join('');
}

// Sipariş satırında miktarı değiştir (tüm işlemler: Depo Transferi, Stok Girişi, Müşteri Çıkışı)
function editTransferLineQty(index, mode) {
    if (index < 0 || index >= transferOrderLines.length) return;
    const line = transferOrderLines[index];
    const p = products.find(function(x) { return x.barcode === line.barcode; });
    const piecesPerBox = (p && p.pieces_per_box) ? p.pieces_per_box : 1;

    var current = line.quantity || 1;
    var promptMsg = 'Miktar girin (Adet):';
    
    if (mode === 'koli') {
        current = (current / piecesPerBox).toFixed(2);
        if (current.endsWith('.00')) current = parseInt(current, 10);
        promptMsg = 'Miktar girin (Koli) [1 koli = ' + piecesPerBox + ' adet]:';
    }

    var input = prompt(promptMsg, String(current));
    if (input === null) return;
    
    var val = parseFloat(input.replace(',', '.'));
    if (!isNaN(val) && val > 0) {
        if (mode === 'koli') {
            line.quantity = Math.round(val * piecesPerBox);
        } else {
            line.quantity = Math.round(val);
        }
        clearTransferRowBlink(index);
        renderTransferOrderTable();
    } else {
        alert('Geçerli bir miktar girin.');
    }
}

// Hedef alanını güncelle
function updateTargetField(operationType) {
    const targetLabel = document.getElementById('operationTargetLabel');
    const targetSelect = document.getElementById('operationTarget');
    const sourceLabel = document.getElementById('operationSourceLabel');
    
    if (operationType === 'Stok Girişi') {
        // Giriş işleminde kaynak depo opsiyonel (Dış kaynak varsayılan)
        if (sourceLabel) sourceLabel.textContent = 'Kaynak (Opsiyonel)';
        if (targetLabel) targetLabel.textContent = 'Hedef Depo';
        populateWarehouseOptions(targetSelect);
    } else if (operationType === 'Depo Transferi') {
        if (sourceLabel) sourceLabel.textContent = 'Kaynak Depo';
        if (targetLabel) targetLabel.textContent = 'Hedef Depo';
        populateWarehouseOptions(targetSelect);
    } else if (operationType === 'Müşteri Çıkışı') {
        if (sourceLabel) sourceLabel.textContent = 'Çıkış Yapılacak Depo';
        if (targetLabel) targetLabel.textContent = 'Müşteri';
        populateCustomerOptions(targetSelect);
    } else {
        if (sourceLabel) sourceLabel.textContent = 'Kaynak Depo';
        if (targetLabel) targetLabel.textContent = 'Hedef Depo';
        populateWarehouseOptions(targetSelect);
    }
}

// Select option'ları doldur
function populateSelectOptions() {
    // Ürünler
    const productSelect = document.getElementById('operationProduct');
    productSelect.innerHTML = '<option value="">Ürün Seçin</option>';
    products.forEach(product => {
        const option = document.createElement('option');
        option.value = product.barcode;
        option.textContent = `${product.name} (${product.barcode})`;
        productSelect.appendChild(option);
    });

    // Depolar
    const sourceSelect = document.getElementById('operationSource');
    sourceSelect.innerHTML = '<option value="">Depo Seçin</option>';
    populateWarehouseOptions(sourceSelect);
}

// Depo option'ları doldur
function populateWarehouseOptions(selectElement) {
    selectElement.innerHTML = '<option value="">Depo Seçin</option>';
    warehouses.forEach(warehouse => {
        const option = document.createElement('option');
        option.value = warehouse.name;
        option.textContent = warehouse.name;
        selectElement.appendChild(option);
    });
}

// Kullanıcı modalındaki bağlı depo select'ini doldur
function populateUserWarehouseSelect(selectedName) {
    const select = document.getElementById('userWarehouse');
    if (!select) return;
    select.innerHTML = '<option value=\"\">Depo Seçin</option>';
    warehouses.forEach(function(w) {
        const opt = document.createElement('option');
        opt.value = w.name;
        opt.textContent = w.name;
        select.appendChild(opt);
    });
    if (selectedName) {
        select.value = selectedName;
    }
}

// Müşteri option'ları doldur
function populateCustomerOptions(selectElement) {
    selectElement.innerHTML = '<option value="">Müşteri Seçin</option>';
    customers.forEach(customer => {
        const option = document.createElement('option');
        option.value = customer.name;
        option.textContent = customer.name;
        selectElement.appendChild(option);
    });
}

// İşlem kaydet (Stok Girişi, Depo Transferi, Müşteri Çıkışı hepsi sipariş modunda)
async function saveOperation() {
    if (!currentUser) {
        alert('Lütfen giriş yapın.');
        return;
    }

    const movementType = document.getElementById('operationType').value;
    const sourceWarehouse = document.getElementById('operationSource').value;
    const targetWarehouse = document.getElementById('operationTarget').value;
    const notes = document.getElementById('operationNotes').value;

    var useOrderMode = movementType === 'Depo Transferi' || movementType === 'Stok Girişi' || movementType === 'Müşteri Çıkışı';
    if (useOrderMode) {
        if (movementType === 'Depo Transferi') {
            if (!sourceWarehouse) {
                alert('Lütfen kaynak depoyu seçin.');
                return;
            }
            if (!targetWarehouse) {
                alert('Lütfen hedef depoyu seçin.');
                return;
            }
            if (sourceWarehouse === targetWarehouse) {
                alert('Kaynak ve hedef depo aynı olamaz.');
                return;
            }
        } else if (movementType === 'Stok Girişi') {
            if (!targetWarehouse) {
                alert('Lütfen hedef depoyu (ürünün gireceği depo) seçin.');
                return;
            }
        } else if (movementType === 'Müşteri Çıkışı') {
            if (!sourceWarehouse) {
                alert('Lütfen çıkış yapılacak depoyu seçin.');
                return;
            }
            if (!targetWarehouse) {
                alert('Lütfen müşteriyi seçin.');
                return;
            }
        }

        var lines = transferOrderLines.slice();
        document.querySelectorAll('.transfer-line-qty').forEach(function(inp, i) {
            if (lines[i]) lines[i].quantity = parseInt(inp.value, 10) || 1;
        });
        if (lines.length === 0) {
            alert('En az bir ürün ekleyin. Barkod okuyarak siparişe ekleyin.');
            return;
        }

        function saveMovementLocally(data) {
            var localRecord = { ...data, id: 'local-' + Date.now() + '-' + Math.random().toString(36).slice(2) };
            stockMovements.push(localRecord);
            var localMovements = getLocalList('stockMovements');
            localMovements.push(localRecord);
            setLocalList('stockMovements', localMovements);
        }

        // Sipariş numarası (tüm satırlar için ortak)
        var orderNo = 'TR-' + new Date().toISOString().slice(0,10).replace(/-/g, '') + '-' + Date.now().toString().slice(-4);
        
        // STOK KONTROLÜ: Depo Transferi ve Müşteri Çıkışı için kaynak depoda yeterli stok olup olmadığını kontrol et
        if (movementType === 'Depo Transferi' || movementType === 'Müşteri Çıkışı') {
            for (var checkIdx = 0; checkIdx < lines.length; checkIdx++) {
                var checkLine = lines[checkIdx];
                var checkQty = checkLine.quantity || 1;
                if (checkQty <= 0) continue;
                
                var currentStock = calculateStockInWarehouse(checkLine.barcode, sourceWarehouse);
                if (currentStock < checkQty) {
                    var product = products.find(function(p) { return p.barcode === checkLine.barcode; });
                    var productName = product ? product.name : checkLine.barcode;
                    var opType = movementType === 'Müşteri Çıkışı' ? 'çıkış' : 'transferi';
                    alert('HATA: Yetersiz stok!\n\n' + productName + ' için ' + sourceWarehouse + ' deposunda sadece ' + currentStock + ' adet var.\n' + opType.charAt(0).toUpperCase() + opType.slice(1) + ' istenen miktar: ' + checkQty + '\n\nİşlem gerçekleştirilmedi.');
                    return;
                }
            }
        }
        
        var saved = 0;
        for (var i = 0; i < lines.length; i++) {
            var line = lines[i];
            var qty = line.quantity || 1;
            if (qty <= 0) continue;
            var formData = {
                movement_type: movementType,
                product_barcode: line.barcode,
                quantity: qty,
                source_warehouse: (movementType === 'Stok Girişi' ? (sourceWarehouse || 'Dış Kaynak') : sourceWarehouse).trim(),
                target_warehouse: targetWarehouse.trim(),
                movement_date: new Date().toISOString(),
                created_by: currentUser.id || currentUser.username,
                notes: notes,
                transfer_order_no: (movementType === 'Depo Transferi') ? orderNo : undefined
            };
            if (movementType === 'Depo Transferi') {
                formData.transfer_status = 'pending';
            }
            try {
                var res = await fetch(getApiUrl('tables/StockMovements'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(formData)
                });
                if (res.ok) {
                    var rec = await res.json();
                    stockMovements.push(rec);
                    saved++;
                } else {
                    saveMovementLocally(formData);
                    saved++;
                }
            } catch (e) {
                console.error('Hareket kayıt hatası:', e);
                saveMovementLocally(formData);
                saved++;
            }
        }
        transferOrderLines = [];
        bootstrap.Modal.getInstance(document.getElementById('operationModal')).hide();
        var msg = movementType === 'Depo Transferi' ? 'Transfer siparişi' : (movementType === 'Stok Girişi' ? 'Stok girişi' : 'Müşteri çıkışı');
        alert(msg + ' kaydedildi. ' + saved + ' kalem hareket oluşturuldu.');
        if (currentSection === 'dashboard') updateDashboard();
        if (currentSection === 'operations') updateOperationsView();
        return;
    }

    alert('Bilinmeyen işlem tipi.');
}

// --- Depolar Arası Sipariş (orders) ---
function generateOrderNo() {
    return 'SIP-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + Date.now().toString().slice(-5);
}

function updateOrdersView() {
    var tbody = document.getElementById('ordersTableBody');
    if (!tbody) return;
    var searchEl = document.getElementById('orderSearchInput');
    var searchTerm = (searchEl && searchEl.value.trim()) ? String(searchEl.value.trim()).toLowerCase() : '';
    var list = transferOrders.slice();
    if (searchTerm) {
        list = list.filter(function(o) {
            var no = String(o.order_no || o.id || '').toLowerCase();
            return no.indexOf(searchTerm) !== -1;
        });
    }
    list.sort(function(a, b) {
        return new Date(b.created_at || 0) - new Date(a.created_at || 0);
    });
    if (list.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">' + (searchTerm ? 'Bu sipariş numarasına uygun kayıt yok.' : 'Henüz sipariş yok. Yeni Sipariş ile oluşturun.') + '</td></tr>';
        return;
    }
    var esc = function(s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
    tbody.innerHTML = list.map(function(o) {
        var statusBadge = o.status === 'approved' ? '<span class="badge bg-success">Onaylandı</span>' : '<span class="badge bg-secondary">Taslak</span>';
        var actions = '';
        var canEdit = currentUser && (currentUser.role === 'admin' || currentUser.role === 'manager' || currentUser.role === 'operator');
        actions += '<button type="button" class="btn btn-outline-secondary btn-sm me-1" onclick="openOrderModal(\'' + esc(o.id) + '\', true)" title="Hızlı Görüntüle (düzeltme yok)"><i class="fas fa-eye"></i></button>';
        if (o.status === 'draft') {
            actions += '<button type="button" class="btn btn-outline-primary btn-sm me-1" onclick="openOrderModal(\'' + esc(o.id) + '\')" title="Düzenle"><i class="fas fa-edit"></i></button>';
            actions += '<button type="button" class="btn btn-success btn-sm me-1" onclick="approveOrder(\'' + esc(o.id) + '\')" title="Siparişi Onayla"><i class="fas fa-check-double"></i></button>';
        } else {
            if (canEdit) {
                actions += '<button type="button" class="btn btn-outline-primary btn-sm" onclick="openOrderModal(\'' + esc(o.id) + '\')" title="Düzenle"><i class="fas fa-edit"></i></button>';
            }
        }
        return '<tr><td><strong>' + esc(o.order_no || o.id) + '</strong></td><td>' + esc(o.source_warehouse) + '</td><td>' + esc(o.target_warehouse) + '</td><td>' + statusBadge + '</td><td>' + (o.created_at ? new Date(o.created_at).toLocaleString('tr-TR') : '-') + '</td><td>' + actions + '</td></tr>';
    }).join('');
}

function openOrderModal(orderId, viewOnly) {
    editingOrderId = orderId || null;
    var isViewOnly = !!viewOnly;
    var modalEl = document.getElementById('orderModal');
    var modalBody = modalEl ? modalEl.querySelector('.modal-body') : null;
    var modalFooter = modalEl ? modalEl.querySelector('.modal-footer') : null;
    var addSection = document.getElementById('orderModalAddSection');
    var orderLinesThActions = document.getElementById('orderLinesThActions');
    var titleEl = document.getElementById('orderModalTitle');
    var orderNoInput = document.getElementById('orderNumber');
    var sourceSelect = document.getElementById('orderSourceWarehouse');
    var targetSelect = document.getElementById('orderTargetWarehouse');
    var barcodeInput = document.getElementById('orderBarcodeInput');
    var btnSave = document.getElementById('btnOrderSaveDraft');
    var btnApprove = document.getElementById('btnOrderApprove');

    if (isViewOnly) {
        if (modalEl) modalEl.dataset.pdfView = '1';
        if (addSection) addSection.style.display = 'none';
        if (modalBody) modalBody.classList.add('order-modal-pdf-view');
        if (modalFooter) modalFooter.style.display = 'none';
        if (orderLinesThActions) { orderLinesThActions.textContent = ''; orderLinesThActions.style.width = '0'; orderLinesThActions.style.padding = '0'; orderLinesThActions.style.border = 'none'; }
    } else {
        if (modalEl) delete modalEl.dataset.pdfView;
        if (addSection) addSection.style.display = '';
        if (modalBody) modalBody.classList.remove('order-modal-pdf-view');
        if (modalFooter) modalFooter.style.display = '';
        if (orderLinesThActions) { orderLinesThActions.textContent = ''; orderLinesThActions.style.width = ''; orderLinesThActions.style.padding = ''; orderLinesThActions.style.border = ''; }
    }

    sourceSelect.innerHTML = '<option value="">Depo Seçin</option>';
    targetSelect.innerHTML = '<option value="">Depo Seçin</option>';
    warehouses.forEach(function(w) {
        var o1 = document.createElement('option');
        o1.value = w.name;
        o1.textContent = w.name;
        sourceSelect.appendChild(o1);
        var o2 = document.createElement('option');
        o2.value = w.name;
        o2.textContent = w.name;
        targetSelect.appendChild(o2);
    });

    if (orderId) {
        var order = transferOrders.find(function(o) { return String(o.id) === String(orderId); });
        if (!order) { alert('Sipariş bulunamadı.'); return; }
        var canEditOrder = currentUser && (currentUser.role === 'admin' || currentUser.role === 'manager' || currentUser.role === 'operator');
        var allowEdit = (order.status === 'draft' || canEditOrder) && !isViewOnly;
        if (titleEl) titleEl.textContent = order.status === 'draft' ? 'Siparişi Düzenle' : (allowEdit ? 'Sipariş Düzenle' : 'Sipariş Görüntüle');
        if (orderNoInput) orderNoInput.value = order.order_no || order.id || '';
        if (sourceSelect) sourceSelect.value = order.source_warehouse || '';
        if (targetSelect) targetSelect.value = order.target_warehouse || '';
        orderLines = (order.lines || []).map(function(l) { return { barcode: l.barcode, name: l.name || l.barcode, quantity: l.quantity || 1 }; });
        if (barcodeInput) barcodeInput.value = '';
        if (btnSave) {
            if (order.status === 'draft' && allowEdit) {
                btnSave.textContent = 'Kaydet (Taslak)';
                btnSave.onclick = saveOrderDraft;
                btnSave.style.display = '';
            } else if (order.status === 'approved' && allowEdit) {
                btnSave.textContent = 'Düzeltmeleri Kaydet';
                btnSave.onclick = saveOrderCorrections;
                btnSave.style.display = '';
            } else {
                btnSave.style.display = 'none';
            }
        }
        if (btnApprove) btnApprove.style.display = order.status === 'draft' && allowEdit ? '' : 'none';
        sourceSelect.disabled = !allowEdit;
        targetSelect.disabled = !allowEdit;
        if (barcodeInput) barcodeInput.disabled = !allowEdit;
    } else {
        if (titleEl) titleEl.textContent = 'Yeni Sipariş';
        if (orderNoInput) orderNoInput.value = '';
        orderLines = [];
        if (btnSave) { btnSave.textContent = 'Kaydet (Taslak)'; btnSave.onclick = saveOrderDraft; btnSave.style.display = ''; }
        if (btnApprove) btnApprove.style.display = '';
        sourceSelect.disabled = false;
        targetSelect.disabled = false;
        if (barcodeInput) { barcodeInput.value = ''; barcodeInput.disabled = false; }
    }
    renderOrderLinesTable();
    var modal = new bootstrap.Modal(modalEl);
    modal.show();
    if (barcodeInput && !isViewOnly && (!orderId || transferOrders.find(function(o) { return String(o.id) === String(orderId); })?.status === 'draft')) {
        setTimeout(function() { barcodeInput.focus(); }, 300);
    }
}

function addOrderLineByBarcode() {
    var input = document.getElementById('orderBarcodeInput');
    var barcode = (input && input.value.trim()) || '';
    if (!barcode) return;
    var product = products.find(function(p) { return p.barcode === barcode || String(p.barcode) === barcode; });
    if (!product) {
        alert('Ürün bulunamadı: ' + barcode);
        return;
    }
    var existing = orderLines.findIndex(function(l) { return l.barcode === product.barcode; });
    if (existing >= 0) {
        orderLines[existing].quantity = (orderLines[existing].quantity || 1) + 1;
    } else {
        orderLines.push({ barcode: product.barcode, name: product.name || product.barcode, quantity: 1 });
    }
    if (input) input.value = '';
    renderOrderLinesTable();
}

function removeOrderLine(index) {
    orderLines.splice(index, 1);
    renderOrderLinesTable();
}

function editOrderLineQty(index) {
    if (index < 0 || index >= orderLines.length) return;
    var current = orderLines[index].quantity || 1;
    var input = prompt('Miktar girin', String(current));
    if (input === null) return;
    var val = parseInt(input, 10);
    if (!isNaN(val) && val >= 1) {
        orderLines[index].quantity = val;
        renderOrderLinesTable();
    }
}

function renderOrderLinesTable() {
    var tbody = document.getElementById('orderLinesTableBody');
    if (!tbody) return;
    var isPdfView = document.getElementById('orderModal') && document.getElementById('orderModal').dataset.pdfView === '1';
    var esc = function(s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
    if (orderLines.length === 0) {
        tbody.innerHTML = '<tr><td colspan="' + (isPdfView ? 2 : 3) + '" class="text-center text-muted">' + (isPdfView ? 'Satır yok' : 'Barkod ile satır ekleyin') + '</td></tr>';
        return;
    }
    if (isPdfView) {
        tbody.innerHTML = orderLines.map(function(line) {
            return '<tr><td class="order-pdf-cell">' + esc(line.name) + ' <span class="text-muted small">(' + esc(line.barcode) + ')</span></td><td class="order-pdf-qty">' + (line.quantity || 1) + '</td></tr>';
        }).join('');
    } else {
        tbody.innerHTML = orderLines.map(function(line, i) {
            return '<tr><td class="align-middle">' + esc(line.name) + ' <small class="text-muted">(' + esc(line.barcode) + ')</small></td>' +
                '<td class="align-middle"><button type="button" class="btn btn-outline-secondary btn-sm w-100" onclick="editOrderLineQty(' + i + ')"><span class="fw-semibold">' + (line.quantity || 1) + '</span> Düzelt</button></td>' +
                '<td class="align-middle text-center"><button type="button" class="btn btn-sm btn-outline-danger" onclick="removeOrderLine(' + i + ')" title="Kaldır"><i class="fas fa-times"></i></button></td></tr>';
        }).join('');
    }
}

function saveOrderDraft() {
    var source = document.getElementById('orderSourceWarehouse') && document.getElementById('orderSourceWarehouse').value;
    var target = document.getElementById('orderTargetWarehouse') && document.getElementById('orderTargetWarehouse').value;
    if (!source || !target) {
        alert('Kaynak ve hedef depo seçin.');
        return;
    }
    if (source === target) {
        alert('Kaynak ve hedef depo aynı olamaz.');
        return;
    }
    if (orderLines.length === 0) {
        alert('En az bir ürün satırı ekleyin.');
        return;
    }
    var now = new Date().toISOString();
    var orderNoInput = document.getElementById('orderNumber');
    if (editingOrderId) {
        var order = transferOrders.find(function(o) { return String(o.id) === String(editingOrderId); });
        if (order && order.status !== 'draft') {
            alert('Sadece taslak sipariş düzenlenebilir.');
            return;
        }
        var payload = {
            id: editingOrderId,
            order_no: order && order.order_no ? order.order_no : generateOrderNo(),
            source_warehouse: source,
            target_warehouse: target,
            lines: orderLines.map(function(l) { return { barcode: l.barcode, name: l.name, quantity: l.quantity || 1 }; }),
            status: 'draft',
            created_at: order ? order.created_at : now,
            created_by: order ? order.created_by : (currentUser && (currentUser.id || currentUser.username)),
            updated_at: now
        };
        var idx = transferOrders.findIndex(function(o) { return String(o.id) === String(editingOrderId); });
        if (idx !== -1) transferOrders[idx] = payload;
        else transferOrders.push(payload);
    } else {
        var newId = 'order-' + Date.now();
        var newOrder = {
            id: newId,
            order_no: generateOrderNo(),
            source_warehouse: source,
            target_warehouse: target,
            lines: orderLines.map(function(l) { return { barcode: l.barcode, name: l.name, quantity: l.quantity || 1 }; }),
            status: 'draft',
            created_at: now,
            created_by: currentUser && (currentUser.id || currentUser.username)
        };
        transferOrders.push(newOrder);
        if (orderNoInput) orderNoInput.value = newOrder.order_no;
        editingOrderId = newId;
    }
    setLocalList('transferOrders', transferOrders);
    alert('Sipariş taslak olarak kaydedildi.');
    bootstrap.Modal.getInstance(document.getElementById('orderModal')).hide();
    updateOrdersView();
}

function saveOrderCorrections() {
    if (!editingOrderId) return;
    var order = transferOrders.find(function(o) { return String(o.id) === String(editingOrderId); });
    if (!order) { alert('Sipariş bulunamadı.'); return; }
    var source = document.getElementById('orderSourceWarehouse') && document.getElementById('orderSourceWarehouse').value;
    var target = document.getElementById('orderTargetWarehouse') && document.getElementById('orderTargetWarehouse').value;
    if (!source || !target) {
        alert('Kaynak ve hedef depo seçin.');
        return;
    }
    if (source === target) {
        alert('Kaynak ve hedef depo aynı olamaz.');
        return;
    }
    if (orderLines.length === 0) {
        alert('En az bir ürün satırı olmalı.');
        return;
    }
    order.source_warehouse = source;
    order.target_warehouse = target;
    order.lines = orderLines.map(function(l) { return { barcode: l.barcode, name: l.name, quantity: l.quantity || 1 }; });
    order.updated_at = new Date().toISOString();
    setLocalList('transferOrders', transferOrders);
    alert('Düzeltmeler kaydedildi.');
    bootstrap.Modal.getInstance(document.getElementById('orderModal')).hide();
    updateOrdersView();
}

async function approveOrderFromModal() {
    var source = document.getElementById('orderSourceWarehouse') && document.getElementById('orderSourceWarehouse').value;
    var target = document.getElementById('orderTargetWarehouse') && document.getElementById('orderTargetWarehouse').value;
    if (!source || !target || orderLines.length === 0) {
        alert('Kaynak, hedef depo ve en az bir satır gerekli. Önce Kaydet (Taslak) yapabilir veya doğrudan onaylayabilirsiniz.');
        return;
    }
    if (source === target) {
        alert('Kaynak ve hedef depo aynı olamaz.');
        return;
    }
    if (editingOrderId) {
        await approveOrder(editingOrderId);
        bootstrap.Modal.getInstance(document.getElementById('orderModal')).hide();
        updateOrdersView();
        return;
    }
    var newId = 'order-' + Date.now();
    var orderNo = generateOrderNo();
    var newOrder = {
        id: newId,
        order_no: orderNo,
        source_warehouse: source,
        target_warehouse: target,
        lines: orderLines.map(function(l) { return { barcode: l.barcode, name: l.name, quantity: l.quantity || 1 }; }),
        status: 'approved',
        created_at: new Date().toISOString(),
        created_by: currentUser && (currentUser.id || currentUser.username),
        approved_at: new Date().toISOString(),
        approved_by: currentUser && (currentUser.username || currentUser.full_name)
    };
    transferOrders.push(newOrder);
    setLocalList('transferOrders', transferOrders);
    await createMovementsFromOrder(newOrder);
    bootstrap.Modal.getInstance(document.getElementById('orderModal')).hide();
    updateOrdersView();
    updateMovementsTable();
    updateDashboard();
    if (typeof updatePendingTransfersView === 'function') updatePendingTransfersView();
    alert('Sipariş onaylandı. Depo transferleri oluşturuldu; hedef depoda Bekleyen Transferler\'de görünecektir.');
}

async function approveOrder(orderId) {
    var order = transferOrders.find(function(o) { return String(o.id) === String(orderId); });
    if (!order) { alert('Sipariş bulunamadı.'); return; }
    if (order.status !== 'draft') { alert('Sadece taslak sipariş onaylanabilir.'); return; }
    
    // Doğrulama: Kaynak depoda yeterli stok var mı?
    // Kullanıcı talebi: "örnek 5 adet istemiş ama 10 veriyor kabul etmesin"
    // Bu kontrol hem miktar hem de ürün doğruluğu için geçerlidir.
    // Sipariş onaylandığında miktar kontrolü yapıyoruz.
    
    for (var i = 0; i < (order.lines || []).length; i++) {
        var line = order.lines[i];
        var currentStock = calculateStockInWarehouse(line.barcode, order.source_warehouse);
        if (currentStock < line.quantity) {
            alert('Yetersiz stok! ' + line.name + ' için kaynak depoda (' + order.source_warehouse + ') sadece ' + currentStock + ' adet var, istenen: ' + line.quantity);
            return;
        }
    }

    order.status = 'approved';
    order.approved_at = new Date().toISOString();
    order.approved_by = currentUser && (currentUser.username || currentUser.full_name);
    setLocalList('transferOrders', transferOrders);
    await createMovementsFromOrder(order);
    updateOrdersView();
    updateMovementsTable();
    updateDashboard();
    if (typeof updatePendingTransfersView === 'function') updatePendingTransfersView();
    alert('Sipariş onaylandı. Depo transferleri oluşturuldu.');
}

async function createMovementsFromOrder(order) {
    var createdBy = currentUser && (currentUser.id || currentUser.username);
    for (var i = 0; i < (order.lines || []).length; i++) {
        var line = order.lines[i];
        var qty = line.quantity || 1;
        if (qty <= 0) continue;
        var formData = {
            movement_type: 'Depo Transferi',
            product_barcode: line.barcode,
            quantity: qty,
            source_warehouse: (order.source_warehouse || '').trim(),
            target_warehouse: (order.target_warehouse || '').trim(),
            movement_date: new Date().toISOString(),
            created_by: createdBy,
            transfer_status: 'pending',
            transfer_order_no: order.order_no
        };
        try {
            var res = await fetch(getApiUrl('tables/StockMovements'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData)
            });
            if (res.ok) {
                var rec = await res.json();
                stockMovements.push(rec);
            } else {
                formData.id = 'local-' + Date.now() + '-' + Math.random().toString(36).slice(2);
                stockMovements.push(formData);
                var localList = getLocalList('stockMovements');
                localList.push(formData);
                setLocalList('stockMovements', localList);
            }
        } catch (e) {
            formData.id = 'local-' + Date.now() + '-' + Math.random().toString(36).slice(2);
            stockMovements.push(formData);
            var localList = getLocalList('stockMovements');
            localList.push(formData);
            setLocalList('stockMovements', localList);
        }
    }
}

// Operations bölümünü güncelle
function updateOperationsView() {
    updateMovementsTable();
}

// Hareketler tablosunu güncelle
function updateMovementsTable() {
    const tbody = document.getElementById('movementsTableBody');
    if (!tbody) return;

    tbody.innerHTML = '';
    
    const isAdmin = currentUser && currentUser.role === 'admin';
    const thSelect = document.getElementById('movementsThSelect');
    const bulkActions = document.getElementById('movementsBulkActions');
    
    if (isAdmin) {
        if (thSelect) thSelect.classList.remove('d-none');
        if (bulkActions) bulkActions.classList.remove('d-none');
    } else {
        if (thSelect) thSelect.classList.add('d-none');
        if (bulkActions) bulkActions.classList.add('d-none');
    }
    
    if (stockMovements.length === 0) {
        tbody.innerHTML = '<tr><td colspan="' + (isAdmin ? 9 : 8) + '" class="text-center text-muted">Henüz hareket bulunmuyor</td></tr>';
        return;
    }

    // Tarihe göre sırala (en yeni önce)
    const sortedMovements = [...stockMovements].sort((a, b) => 
        new Date(b.movement_date) - new Date(a.movement_date)
    );

    const allowEdit = canEditMovements();

    sortedMovements.forEach(movement => {
        const product = products.find(p => p.barcode === movement.product_barcode);
        const user = users.find(u => u.id === movement.created_by) || 
                    { full_name: 'Bilinmeyen Kullanıcı', username: 'unknown' };
        
        // Badge rengi belirleme (yeni ve eski isimler için)
        var badgeColor = 'secondary';
        var mType = movement.movement_type;
        if (mType === 'Stok Girişi' || mType === 'Giriş') {
            badgeColor = 'success';
        } else if (mType === 'Depo Transferi' || mType === 'Sevk') {
            badgeColor = 'warning';
        } else if (mType === 'Müşteri Çıkışı' || mType === 'Çıkış') {
            badgeColor = 'danger';
        }
        var isPendingTransfer = (mType === 'Depo Transferi' || mType === 'Sevk') && movement.transfer_status === 'pending';
        var isAdmin = currentUser && currentUser.role === 'admin';
        var canAcceptTransfer = isPendingTransfer && (isAdmin || isCurrentUserManagerOfWarehouse(movement.target_warehouse));

        var row = document.createElement('tr');
        var actionsHtml = '';
        if (canAcceptTransfer) {
            actionsHtml += '<button class="btn btn-success btn-sm me-1" onclick="acceptTransfer(\'' + movement.id + '\')" title="Teslim Al / Kabul Et"><i class="fas fa-check-double me-1"></i>Teslim Al</button>';
        }
        if (allowEdit) {
            actionsHtml += '<button class="btn btn-outline-primary btn-sm" onclick="editMovement(\'' + movement.id + '\')" title="Düzenle"><i class="fas fa-edit"></i></button>';
            actionsHtml += ' <button class="btn btn-outline-danger btn-sm" onclick="deleteMovement(\'' + movement.id + '\')" title="Sil"><i class="fas fa-trash"></i></button>';
        }
        var actionsTd = actionsHtml ? '<td><div class="btn-group btn-group-sm">' + actionsHtml + '</div></td>' : '<td><span class="text-muted">-</span></td>';

        var badgeExtra = isPendingTransfer ? ' <span class="badge bg-secondary">Beklemede</span>' : '';
        var selectTd = isAdmin ? '<td><input type="checkbox" class="form-check-input movement-row-select" data-movement-id="' + movement.id + '"></td>' : '';

        row.innerHTML = selectTd + `
            <td>
                <span class="badge bg-${badgeColor}">
                    ${movement.movement_type}
                </span>${badgeExtra}
            </td>
            <td>${product?.name || 'Bilinmeyen Ürün'}</td>
            <td>${movement.quantity} ${product?.unit || 'adet'}</td>
            <td>${movement.source_warehouse}</td>
            <td>${movement.target_warehouse}</td>
            <td>${new Date(movement.movement_date).toLocaleDateString()}</td>
            <td>
                <div class="d-flex align-items-center">
                    <i class="fas fa-user-circle me-1 text-primary"></i>
                    <span>${user.full_name || user.username}</span>
                </div>
            </td>
            ${actionsTd}
        `;
        
        tbody.appendChild(row);
    });
    
    // Tümünü seç checkbox event listener
    const chkAll = document.getElementById('movementsChkAll');
    if (chkAll && isAdmin) {
        chkAll.onchange = function() {
            const checked = this.checked;
            document.querySelectorAll('.movement-row-select').forEach(function(chk) {
                chk.checked = checked;
            });
        };
    }
}

// Tüm hareketleri seç/kaldır
function toggleAllMovements(headerCb) {
    const checked = headerCb.checked;
    document.querySelectorAll('.movement-row-select').forEach(function(chk) {
        chk.checked = checked;
    });
}

// Seçili hareketleri toplu sil (yönetici)
async function deleteSelectedMovements() {
    if (!currentUser || currentUser.role !== 'admin') {
        alert('Bu işlem sadece Yöneticiler tarafından yapılabilir.');
        return;
    }
    const checkboxes = Array.from(document.querySelectorAll('.movement-row-select:checked'));
    if (checkboxes.length === 0) {
        alert('Lütfen silmek için en az bir hareket seçin.');
        return;
    }
    const movementIds = checkboxes.map(function(cb) { return cb.getAttribute('data-movement-id'); });
    if (!confirm('Seçili ' + movementIds.length + ' hareketi silmek istediğinize emin misiniz? Bu işlem geri alınamaz.')) {
        return;
    }
    var deleted = 0;
    var failed = 0;
    for (var i = 0; i < movementIds.length; i++) {
        try {
            await deleteMovement(movementIds[i], true);
            deleted++;
        } catch (e) {
            console.error('Hareket silme hatası:', e);
            failed++;
        }
    }
    alert('Toplam ' + deleted + ' hareket silindi.' + (failed > 0 ? ' ' + failed + ' hareket silinemedi.' : ''));
    updateMovementsTable();
    updateDashboard();
}

// Depo transferi teslim al / kabul et (sadece hedef depo sorumlusu)
async function acceptTransfer(movementId) {
    if (!currentUser) return;
    var idx = stockMovements.findIndex(function(m) { return String(m.id) === String(movementId); });
    if (idx === -1) {
        alert('Hareket bulunamadı.');
        return;
    }
    await acceptTransferMovement(stockMovements[idx], false);
}

// Tek bir transfer hareketini kabul et (iç kullanım)
async function acceptTransferMovement(m, silent) {
    if (!currentUser || !m) return;
    var mType = m.movement_type;
    if ((mType !== 'Depo Transferi' && mType !== 'Sevk') || m.transfer_status !== 'pending') {
        if (!silent) alert('Bu hareket teslim alınamaz.');
        return;
    }
    if (!isCurrentUserManagerOfWarehouse(m.target_warehouse) && currentUser.role !== 'admin') {
        if (!silent) alert('Sadece hedef depo sorumlusu veya Yönetici teslim alabilir.');
        return;
    }
    var updated = {
        transfer_status: 'accepted',
        accepted_at: new Date().toISOString(),
        accepted_by: currentUser.username || currentUser.full_name
    };
    try {
        if (m.id && !String(m.id).startsWith('local-')) {
            var res = await fetch(getApiUrl('tables/StockMovements/' + m.id), {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(updated)
            });
            if (!res.ok) throw new Error('Sunucu güncellenemedi');
        }
    } catch (e) {
        console.warn('Transfer kabul (sunucu) hatası:', e);
    }
    // Hafızada ve yerelde güncelle
    var idx = stockMovements.findIndex(function(x) { return String(x.id) === String(m.id); });
    if (idx !== -1) {
        stockMovements[idx] = Object.assign({}, m, updated);
    }
    var localList = getLocalList('stockMovements');
    var localIdx = localList.findIndex(function(x) { return String(x.id) === String(m.id); });
    if (localIdx !== -1) {
        localList[localIdx] = stockMovements[idx] || Object.assign({}, m, updated);
        setLocalList('stockMovements', localList);
    }
    if (!silent) {
        alert('Transfer teslim alındı. Stok hedef depoya eklendi.');
        updateMovementsTable();
        updateDashboard();
        if (currentSection === 'operations') updateOperationsView();
    }
}

// Bekleyen transfer siparişleri sayfasını güncelle
function updatePendingTransfersView() {
    const tbody = document.getElementById('pendingTransfersTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';
    if (!currentUser) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">Lütfen giriş yapın.</td></tr>';
        return;
    }
    // Bekleyen transferler:
    // - Yönetici (admin) ise TÜM depolardaki pending sevkleri görür
    // - Diğer rollerde sadece hedef deposu kendisine bağlı olanları görür
    var isAdmin = currentUser && currentUser.role === 'admin';
    var pending = stockMovements.filter(function(m) {
        var t = m.movement_type;
        if (!((t === 'Depo Transferi' || t === 'Sevk') && m.transfer_status === 'pending')) return false;
        if (isAdmin) return true;
        return isCurrentUserManagerOfWarehouse(m.target_warehouse);
    });
    if (pending.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">Size bağlı depolara ait bekleyen transfer siparişi bulunmuyor.</td></tr>';
        return;
    }
    // Sipariş numarasına göre grupla
    var groups = {};
    pending.forEach(function(m) {
        var orderNo = m.transfer_order_no || ('TR-' + (m.id || '').toString());
        if (!groups[orderNo]) {
            groups[orderNo] = {
                orderNo: orderNo,
                source: (m.source_warehouse || '').trim(),
                target: (m.target_warehouse || '').trim(),
                date: m.movement_date,
                items: [],
                ids: []
            };
        }
        var product = products.find(function(p) { return p.barcode === m.product_barcode; });
        var name = product ? product.name : m.product_barcode;
        groups[orderNo].items.push(name + ' (' + (m.quantity || 0) + ')');
        groups[orderNo].ids.push(m.id);
    });
    var list = Object.values(groups).sort(function(a, b) {
        return new Date(a.date) - new Date(b.date);
    });
    list.forEach(function(g) {
        var tr = document.createElement('tr');
        tr.style.cursor = 'pointer';
        tr.title = 'Detayları görmek için çift tıklayın';
        tr.ondblclick = function() {
            showPendingTransferDetails(g.orderNo);
        };
        tr.innerHTML = ''
            + '<td><input type="checkbox" class="form-check-input pending-transfer-check" data-order-no="' + g.orderNo + '"></td>'
            + '<td><span class="badge bg-warning text-dark">' + g.orderNo + '</span></td>'
            + '<td>' + (g.source || '-') + '</td>'
            + '<td>' + (g.target || '-') + '</td>'
            + '<td><small>' + g.items.join('<br>') + '</small></td>'
            + '<td>' + (g.date ? new Date(g.date).toLocaleString('tr-TR') : '-') + '</td>';
        tbody.appendChild(tr);
    });
}

// Bekleyen transfer detaylarını göster
function showPendingTransferDetails(orderNo) {
    if (!orderNo) return;
    
    // Önce transferOrders içinde ara (eğer SIP- ile başlıyorsa oradadır)
    var order = transferOrders.find(function(o) { 
        return (o.order_no === orderNo || o.id === orderNo); 
    });

    var finalOrder = null;

    if (order) {
        finalOrder = order;
    } else {
        // Eğer sipariş listede yoksa (direkt stok hareketinden gelmiş olabilir), 
        // o sipariş numarasına ait tüm hareketleri bul ve göster
        var movements = stockMovements.filter(function(m) {
            var mOrderNo = m.transfer_order_no || ('TR-' + (m.id || '').toString());
            return mOrderNo === orderNo;
        });

        if (movements.length === 0) {
            alert('Sipariş detayları bulunamadı.');
            return;
        }

        finalOrder = {
            id: orderNo,
            order_no: orderNo,
            source_warehouse: (movements[0].source_warehouse || '').trim(),
            target_warehouse: (movements[0].target_warehouse || '').trim(),
            status: 'approved',
            lines: movements.map(function(m) {
                var p = products.find(function(prod) { return prod.barcode === m.product_barcode; });
                return {
                    barcode: m.product_barcode,
                    name: p ? p.name : m.product_barcode,
                    quantity: m.quantity
                };
            })
        };
    }

    if (finalOrder) {
        openTransferValidationModal(finalOrder);
    }
}

// Transfer Doğrulama Modalı Aç
function openTransferValidationModal(order) {
    currentTvOrder = order;
    tvScannedItems = {};
    tvIsManagerApproved = false;
    
    // UI Hazırla
    document.getElementById('tvOrderNo').textContent = order.order_no || order.id;
    document.getElementById('tvRoute').textContent = order.source_warehouse + ' ➔ ' + order.target_warehouse;
    document.getElementById('tvBarcodeInput').value = '';
    document.getElementById('tvFeedback').innerHTML = '';
    document.getElementById('tvFeedback').className = 'mt-2 small';
    document.getElementById('tvApprovalWarning').classList.add('d-none');
    document.getElementById('tvBtnNotifyManager').classList.add('d-none');
    document.getElementById('tvNotificationSent').classList.add('d-none');
    document.getElementById('tvBtnCheckStatus').classList.add('d-none');
    document.getElementById('tvBtnComplete').disabled = true;

    renderTransferValidationTable();

    // Mevcut bir onay talebi var mı kontrol et
    checkTransferValidationStatus();

    var modal = new bootstrap.Modal(document.getElementById('transferValidationModal'));
    modal.show();

    // Modal açıldığında barkod alanına odaklan
    setTimeout(function() {
        document.getElementById('tvBarcodeInput').focus();
    }, 500);

    // Enter tuşu ile barkod okutma
    const tvInput = document.getElementById('tvBarcodeInput');
    const onEnter = function(e) {
        if (e.key === 'Enter') {
            e.preventDefault();
            scanTransferBarcode();
        }
    };
    tvInput.removeEventListener('keypress', onEnter); // Varsa temizle
    tvInput.addEventListener('keypress', onEnter);
}

// Tabloyu Güncelle
function renderTransferValidationTable() {
    var tbody = document.getElementById('tvTableBody');
    if (!tbody || !currentTvOrder) return;

    var esc = function(s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
    
    tbody.innerHTML = currentTvOrder.lines.map(function(line) {
        var scanned = tvScannedItems[line.barcode] || 0;
        var ordered = line.quantity || 0;
        
        // Ürün koli bilgisi
        var p = products.find(function(prod) { return prod.barcode === line.barcode; });
        var piecesPerBox = (p && p.pieces_per_box) ? p.pieces_per_box : 1;
        
        var boxOrdered = (ordered / piecesPerBox).toFixed(2);
        if (boxOrdered.endsWith('.00')) boxOrdered = parseInt(boxOrdered, 10);
        
        var boxScanned = (scanned / piecesPerBox).toFixed(2);
        if (boxScanned.endsWith('.00')) boxScanned = parseInt(boxScanned, 10);
        
        // Kaynak depodaki güncel stoğu hesapla
        var sourceStock = calculateStockInWarehouse(line.barcode, currentTvOrder.source_warehouse);
        var boxStock = (sourceStock / piecesPerBox).toFixed(2);
        if (boxStock.endsWith('.00')) boxStock = parseInt(boxStock, 10);
        
        var statusIcon = '';
        var rowClass = '';
        
        if (scanned === 0) {
            statusIcon = '<span class="badge bg-secondary">Bekliyor</span>';
        } else if (scanned < ordered) {
            statusIcon = '<span class="badge bg-warning text-dark">Eksik (' + (ordered - scanned) + ')</span>';
            rowClass = 'table-warning';
        } else if (scanned === ordered) {
            statusIcon = '<span class="badge bg-success"><i class="fas fa-check me-1"></i>Tamam</span>';
            rowClass = 'table-success';
        } else {
            statusIcon = '<span class="badge bg-danger">Fazla!</span>';
            rowClass = 'table-danger';
        }

        var stockBadgeClass = sourceStock < ordered ? 'bg-danger' : 'bg-info';

        return '<tr class="' + rowClass + '">' +
            '<td><div class="fw-bold">' + esc(line.name) + '</div><small class="text-muted">' + esc(line.barcode) + ' [1 Koli: ' + piecesPerBox + ' Adet]</small></td>' +
            '<td class="text-center">' +
                '<span class="badge ' + stockBadgeClass + ' d-block mb-1">' + sourceStock + ' Adet</span>' +
                '<small class="text-muted">' + boxStock + ' Koli</small>' +
            '</td>' +
            '<td class="text-center">' +
                '<div class="fw-bold fs-5">' + ordered + '</div>' +
                '<small class="text-muted">' + boxOrdered + ' Koli</small>' +
            '</td>' +
            '<td class="text-center">' +
                '<div class="d-flex flex-column align-items-center justify-content-center">' +
                    '<div class="d-flex align-items-center gap-2">' +
                        '<span class="fw-bold fs-4 text-primary">' + scanned + '</span>' +
                        '<button class="btn btn-sm btn-outline-secondary p-1" onclick="manuallyUpdateTvScanned(\'' + line.barcode + '\')" title="Miktarı Düzenle">' +
                            '<i class="fas fa-edit fa-xs"></i>' +
                        '</button>' +
                    '</div>' +
                    '<small class="text-muted">' + boxScanned + ' Koli</small>' +
                '</div>' +
            '</td>' +
            '<td class="text-center">' + statusIcon + '</td>' +
            '</tr>';
    }).join('');

    checkTransferValidationStatus();
}

// Manuel Miktar Güncelleme
function manuallyUpdateTvScanned(barcode) {
    var line = currentTvOrder.lines.find(function(l) { return l.barcode === barcode; });
    if (!line) return;

    var p = products.find(function(prod) { return prod.barcode === barcode; });
    var piecesPerBox = (p && p.pieces_per_box) ? p.pieces_per_box : 1;

    var current = tvScannedItems[barcode] || 0;
    var currentBox = (current / piecesPerBox).toFixed(2);
    if (currentBox.endsWith('.00')) currentBox = parseInt(currentBox, 10);

    var choice = confirm('Miktarı KOLİ olarak girmek için TAMAM, ADET olarak girmek için İPTAL butonuna basın.\n\n(Şu anki: ' + current + ' Adet / ' + currentBox + ' Koli)');
    
    var promptMsg = choice ? 'Koli miktarını girin (1 koli = ' + piecesPerBox + ' adet):' : 'Adet miktarını girin:';
    var defaultVal = choice ? currentBox : current;

    var newValStr = prompt(promptMsg, defaultVal);
    if (newValStr === null) return; // İptal
    
    var val = parseFloat(newValStr.replace(',', '.'));
    if (isNaN(val) || val < 0) {
        alert('Lütfen geçerli bir sayı girin.');
        return;
    }

    var newVal = choice ? Math.round(val * piecesPerBox) : Math.round(val);

    if (newVal > line.quantity) {
        alert('HATA: Sipariş miktarı (' + line.quantity + ') aşılamaz!');
        return;
    }

    // KAYNAK STOK KONTROLÜ
    var sourceStock = calculateStockInWarehouse(barcode, currentTvOrder.source_warehouse);
    if (newVal > sourceStock) {
        alert('HATA: Kaynak depoda yeterli stok yok! (Mevcut: ' + sourceStock + ')');
        return;
    }

    tvScannedItems[barcode] = newVal;
    renderTransferValidationTable();
    checkTransferValidationStatus();
    
    var feedback = document.getElementById('tvFeedback');
    feedback.textContent = 'GÜNCELLENDİ: ' + line.name + ' (' + newVal + ' Adet)';
    feedback.className = 'mt-2 small text-info fw-bold';
}

// Barkod Okut
function scanTransferBarcode() {
    var input = document.getElementById('tvBarcodeInput');
    var barcode = input.value.trim();
    var feedback = document.getElementById('tvFeedback');
    
    if (!barcode) return;
    input.value = '';

    // Siparişte bu barkod var mı?
    var line = currentTvOrder.lines.find(function(l) { return l.barcode === barcode; });
    
    if (!line) {
        feedback.textContent = 'HATA: "' + barcode + '" siparişte bulunmuyor!';
        feedback.className = 'mt-2 small text-danger fw-bold animate__animated animate__shakeX';
        return;
    }

    // --- SIKI KONTROL MANTIĞI ---
    // Eğer hali hazırda eksik okutulmuş bir ürün varsa ve farklı bir barkod okutuluyorsa engelle
    // (Ancak yönetici onayı varsa veya eksik ürün yoksa devam edebilir)
    var activeIncompleteLine = currentTvOrder.lines.find(function(l) {
        var s = tvScannedItems[l.barcode] || 0;
        return s > 0 && s < l.quantity;
    });

    if (activeIncompleteLine && activeIncompleteLine.barcode !== barcode && !tvIsManagerApproved) {
        feedback.innerHTML = 'HATA: "' + activeIncompleteLine.name + '" henüz tamamlanmadı!<br>Eksik miktar için yönetici onayı alınmadan diğer ürüne geçilemez.';
        feedback.className = 'mt-2 small text-danger fw-bold animate__animated animate__shakeX';
        
        // Butonları güncelle
        checkTransferValidationStatus();
        return;
    }
    // ----------------------------

    var currentScanned = tvScannedItems[barcode] || 0;
    var ordered = line.quantity || 0;

    // KAYNAK STOK KONTROLÜ
    var sourceStock = calculateStockInWarehouse(barcode, currentTvOrder.source_warehouse);
    if (currentScanned + 1 > sourceStock) {
        feedback.innerHTML = 'HATA: Kaynak depoda yeterli stok yok!<br>(Mevcut: ' + sourceStock + ')';
        feedback.className = 'mt-2 small text-danger fw-bold animate__animated animate__shakeX';
        return;
    }

    // Fazla ürün kontrolü
    if (currentScanned + 1 > ordered) {
        feedback.textContent = 'HATA: "' + line.name + '" için sipariş miktarı (' + ordered + ') aşılamaz!';
        feedback.className = 'mt-2 small text-danger fw-bold animate__animated animate__shakeX';
        return;
    }

    // Eksik miktar varken başka ürün okutma kontrolü
    // Kullanıcı dedi ki: "99 girsa diğer barkodu okutmasına izin vermeyecek yetkili onayı isteyecek"
    // Bu, ŞU ANKİ barkoddan farklı bir barkod okutulmaya çalışıldığında, 
    // eğer HERHANGİ BİR ürün eksikse (veya belki sadece bir önceki ürün?) engel olmalı.
    // Genelde bu "mevcut ürünü bitir" mantığıdır.
    
    var incompleteLine = currentTvOrder.lines.find(function(l) {
        var s = tvScannedItems[l.barcode] || 0;
        return s > 0 && s < l.quantity;
    });

    // Transferi Tamamla
    if (!tvIsManagerApproved) {
        // Talebin durumu onaylandı mı?
        var existingReq = approvalRequests.find(function(r) {
            return r.orderId === (currentTvOrder.order_no || currentTvOrder.id) && r.status === 'approved';
        });
        if (existingReq) {
            tvIsManagerApproved = true;
        } else {
            // Bekleyen var mı?
            var pendingReq = approvalRequests.find(function(r) {
                return r.orderId === (currentTvOrder.order_no || currentTvOrder.id) && r.status === 'pending';
            });
            if (pendingReq) {
                document.getElementById('tvBtnNotifyManager').classList.add('d-none');
                document.getElementById('tvNotificationSent').classList.remove('d-none');
                document.getElementById('tvBtnCheckStatus').classList.remove('d-none');
            }
        }
    }

    if (incompleteLine && incompleteLine.barcode !== barcode && !tvIsManagerApproved) {
        feedback.textContent = 'DİKKAT: "' + incompleteLine.name + '" eksik okutuldu. Diğer ürüne geçmek için yönetici onayı gerekli!';
        feedback.className = 'mt-2 small text-warning fw-bold';
        document.getElementById('tvApprovalWarning').classList.remove('d-none');
        document.getElementById('tvBtnNotifyManager').classList.remove('d-none');
        return;
    }

    // Okutma başarılı
    tvScannedItems[barcode] = currentScanned + 1;
    feedback.textContent = 'OK: ' + line.name + ' (' + tvScannedItems[barcode] + '/' + ordered + ')';
    feedback.className = 'mt-2 small text-success fw-bold';
    
    renderTransferValidationTable();
    input.focus();
}

// Durumu Kontrol Et (Tamamlandı mı?)
function checkTransferValidationStatus(forceCheck) {
    if (!currentTvOrder) return;
    
    var orderId = currentTvOrder.order_no || currentTvOrder.id;

    // Yönetici onayını kontrol et (global listeden)
    var isApproved = approvalRequests.some(function(r) {
        return r.orderId === orderId && r.status === 'approved';
    });
    
    if (isApproved) {
        tvIsManagerApproved = true;
    }

    var isAllComplete = currentTvOrder.lines.every(function(line) {
        return (tvScannedItems[line.barcode] || 0) === line.quantity;
    });

    var hasAnyIncomplete = currentTvOrder.lines.some(function(line) {
        var s = tvScannedItems[line.barcode] || 0;
        return s > 0 && s < line.quantity;
    });

    var btnComplete = document.getElementById('tvBtnComplete');
    
    if (isAllComplete || tvIsManagerApproved) {
        btnComplete.disabled = false;
    } else {
        btnComplete.disabled = true;
    }

    // Eğer yönetici onayı verildiyse uyarıyı gizle
    if (tvIsManagerApproved) {
        document.getElementById('tvApprovalWarning').classList.add('d-none');
        document.getElementById('tvBtnNotifyManager').classList.add('d-none');
        document.getElementById('tvBtnAuthorize').classList.add('d-none');
        document.getElementById('tvNotificationSent').classList.add('d-none');
        document.getElementById('tvBtnCheckStatus').classList.add('d-none');
    } else {
        // Eğer eksik varsa (en az bir ürün okutulmuş ama hepsi değil)
        var hasDeficiency = currentTvOrder.lines.some(function(l) {
            var s = tvScannedItems[l.barcode] || 0;
            return s > 0 && s < l.quantity;
        });

        if (hasDeficiency) {
            document.getElementById('tvApprovalWarning').classList.remove('d-none');
            
            // Kullanıcının kendisi yetkili mi?
            var canApprove = currentUser && currentUser.permissions && currentUser.permissions.approveDeficiency === true;
            
            if (canApprove) {
                document.getElementById('tvBtnAuthorize').classList.remove('d-none');
                document.getElementById('tvBtnNotifyManager').classList.add('d-none');
            } else {
                document.getElementById('tvBtnAuthorize').classList.add('d-none');
                // Bildirim gönderilmiş mi?
                var pendingReq = approvalRequests.find(function(r) { return r.orderId === orderId && r.status === 'pending'; });
                if (pendingReq) {
                    document.getElementById('tvNotificationSent').classList.remove('d-none');
                    document.getElementById('tvBtnCheckStatus').classList.remove('d-none');
                    document.getElementById('tvBtnNotifyManager').classList.add('d-none');
                } else {
                    document.getElementById('tvBtnNotifyManager').classList.remove('d-none');
                }
            }
        }
    }
    
    if (forceCheck && !tvIsManagerApproved) {
        alert('Henüz onay verilmemiş veya ürünler eksik.');
    }
}

// Yöneticiye Onay Talebi Gönder
function sendManagerApprovalRequest() {
    if (!currentTvOrder) return;
    
    var orderId = currentTvOrder.order_no || currentTvOrder.id;
    var existing = approvalRequests.find(function(r) { return r.orderId === orderId && r.status === 'pending'; });
    
    if (existing) {
        alert('Zaten bekleyen bir onay talebiniz var.');
        return;
    }

    var incompleteItems = currentTvOrder.lines.filter(function(l) {
        return (tvScannedItems[l.barcode] || 0) < l.quantity;
    }).map(function(l) {
        return {
            barcode: l.barcode,
            name: l.name,
            ordered: l.quantity,
            scanned: tvScannedItems[l.barcode] || 0
        };
    });

    if (incompleteItems.length === 0) {
        alert('Eksik ürün bulunmuyor.');
        return;
    }

    var request = {
        id: 'REQ-' + Date.now(),
        type: 'transfer_deficiency',
        orderId: orderId,
        requester: currentUser ? (currentUser.full_name || currentUser.username) : 'Operatör',
        items: incompleteItems,
        status: 'pending',
        created_at: new Date().toISOString()
    };

    approvalRequests.push(request);
    setLocalList('approvalRequests', approvalRequests);
    updateNotificationBadge(); // Bildirim animasyonunu hemen başlat

    document.getElementById('tvBtnNotifyManager').classList.add('d-none');
    document.getElementById('tvNotificationSent').classList.remove('d-none');
    document.getElementById('tvBtnCheckStatus').classList.remove('d-none');
    
    alert('Yöneticiye bildirim gönderildi. Onay bekleniyor.');
}

// Eksik Miktar Yetkili Onayı (Yetkili kullanıcı tarafından direkt onay)
function authorizeTransferDeficiency() {
    if (!currentUser || !currentUser.permissions || currentUser.permissions.approveDeficiency !== true) {
        alert('Bu işlem için yetkiniz bulunmamaktadır.');
        return;
    }
    
    if (confirm('Eksik miktarlar ile transferi tamamlamayı onaylıyor musunuz?')) {
        tvIsManagerApproved = true;
        checkTransferValidationStatus();
        alert('Yetkili onayı verildi. Transferi tamamlayabilirsiniz.');
    }
}

// Yönetici Onay Taleplerini Yönetme (Bildirimler)
function updateNotificationBadge() {
    var badge = document.getElementById('notificationBadge');
    var navItem = document.getElementById('navNotificationsItem');
    var bellIcon = navItem ? navItem.querySelector('.fa-bell') : null;
    if (!badge || !navItem) return;

    // Sadece admin ve manager görebilir
    if (!currentUser || (currentUser.role !== 'admin' && currentUser.role !== 'manager')) {
        navItem.style.display = 'none';
        return;
    }

    var pendingCount = approvalRequests.filter(function(r) { return r.status === 'pending'; }).length;
    
    navItem.style.display = '';
    if (pendingCount > 0) {
        badge.textContent = pendingCount;
        badge.style.display = '';
        
        // Animasyon ekle
        badge.classList.remove('notification-active', 'badge-pulsing');
        // Animasyon resetlemek için force reflow
        void badge.offsetWidth;
        badge.classList.add('notification-active', 'badge-pulsing');
        
        // Bell icon de yanıp sönecek şekilde
        if (bellIcon) {
            bellIcon.classList.remove('notification-ringing');
            void bellIcon.offsetWidth;
            bellIcon.classList.add('notification-ringing');
        }
    } else {
        badge.style.display = 'none';
        badge.classList.remove('notification-active', 'badge-pulsing');
        if (bellIcon) bellIcon.classList.remove('notification-ringing');
    }
}

function showNotificationsModal() {
    var modal = new bootstrap.Modal(document.getElementById('notificationsModal'));
    renderNotificationsList();
    modal.show();
}

function renderNotificationsList() {
    var listEl = document.getElementById('notificationsList');
    var emptyEl = document.getElementById('notificationsEmpty');
    if (!listEl) return;

    var pending = approvalRequests.filter(function(r) { return r.status === 'pending'; });
    
    if (pending.length === 0) {
        listEl.innerHTML = '';
        if (emptyEl) emptyEl.classList.remove('d-none');
    } else {
        if (emptyEl) emptyEl.classList.add('d-none');
        listEl.innerHTML = pending.map(function(req) {
            var itemsHtml = req.items.map(function(item) {
                return '<div><small>• ' + item.name + ' (Sipariş: ' + item.ordered + ', Okutulan: ' + item.scanned + ')</small></div>';
            }).join('');
            
            return '<div class="list-group-item">' +
                '<div class="d-flex w-100 justify-content-between align-items-center mb-2">' +
                    '<h6 class="mb-0 text-primary">Sipariş: ' + req.orderId + '</h6>' +
                    '<small class="text-muted">' + new Date(req.created_at).toLocaleTimeString() + '</small>' +
                '</div>' +
                '<p class="mb-1 text-dark"><strong>Talep Eden:</strong> ' + req.requester + '</p>' +
                '<div class="mb-2 bg-light p-2 rounded border">' + itemsHtml + '</div>' +
                '<div class="d-flex justify-content-end gap-2">' +
                    '<button class="btn btn-sm btn-outline-danger" onclick="rejectApprovalRequest(\'' + req.id + '\')">Reddet</button>' +
                    '<button class="btn btn-sm btn-success" onclick="approveApprovalRequest(\'' + req.id + '\')">Onayla</button>' +
                '</div>' +
            '</div>';
        }).join('');
    }
}

function approveApprovalRequest(reqId) {
    var idx = approvalRequests.findIndex(function(r) { return r.id === reqId; });
    if (idx === -1) return;

    approvalRequests[idx].status = 'approved';
    approvalRequests[idx].approved_at = new Date().toISOString();
    approvalRequests[idx].approved_by = currentUser.username;
    
    setLocalList('approvalRequests', approvalRequests);
    updateNotificationBadge();
    renderNotificationsList();
    
    // Eğer operatör ekranı açıksa ve aynı tarayıcıdaysa (local test için)
    if (currentTvOrder && approvalRequests[idx].orderId === (currentTvOrder.order_no || currentTvOrder.id)) {
        tvIsManagerApproved = true;
        checkTransferValidationStatus();
    }
}

function rejectApprovalRequest(reqId) {
    if (!confirm('Talebi reddetmek istediğinize emin misiniz?')) return;
    var idx = approvalRequests.findIndex(function(r) { return r.id === reqId; });
    if (idx === -1) return;

    approvalRequests[idx].status = 'rejected';
    setLocalList('approvalRequests', approvalRequests);
    updateNotificationBadge();
    renderNotificationsList();
}


// Transferi Tamamla
async function completeTransferValidation() {
    if (!currentTvOrder) return;

    // Eksik ürün var mı? (Yönetici onayı ile geçilmiş olabilir)
    var incompleteItems = currentTvOrder.lines.filter(function(l) {
        return (tvScannedItems[l.barcode] || 0) < l.quantity;
    });

    if (incompleteItems.length > 0 && !tvIsManagerApproved) {
        alert('Eksik ürünler var. Tamamlamak için yönetici onayı gereklidir.');
        return;
    }

    if (!confirm('Okutulan ürünler ile transferi onaylamak istiyor musunuz?')) return;

    // Transfer hareketlerini bul ve kabul et
    var orderNo = currentTvOrder.order_no || currentTvOrder.id;
    var movementsToAccept = stockMovements.filter(function(m) {
        var mOrderNo = m.transfer_order_no || ('TR-' + (m.id || '').toString());
        return mOrderNo === orderNo && m.transfer_status === 'pending';
    });

    for (var i = 0; i < movementsToAccept.length; i++) {
        var m = movementsToAccept[i];
        var scannedQty = tvScannedItems[m.product_barcode] || 0;
        
        // Eğer miktar okutulandan farklı ise (eksik onaylandıysa) hareketi güncellemek gerekebilir?
        // Kullanıcı "eksik ürün veremeyecek" dedi ama sonra "yönetici onay verirse okutucak" dedi.
        // Bu durumda miktar güncellenmeli mi yoksa olduğu gibi mi kabul edilmeli?
        // Genelde eksik miktar kabul ediliyorsa hareket miktarı okutulan miktar olarak güncellenir.
        
        if (scannedQty === 0) {
            // Hiç okutulmadıysa bu hareketi iptal mi etmeli yoksa bekletmeli mi?
            // Şimdilik kabul etmiyoruz.
            continue;
        }

        if (scannedQty < m.quantity) {
            // Miktarı güncelle (PATCH)
            m.quantity = scannedQty;
            try {
                if (m.id && !String(m.id).startsWith('local-')) {
                    await fetch(getApiUrl('tables/StockMovements/' + m.id), {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ quantity: scannedQty })
                    });
                }
            } catch(e) {}
        }

        await acceptTransferMovement(m, true);
    }

    // Sipariş durumunu güncelle
    var orderIdx = transferOrders.findIndex(function(o) { return o.id === currentTvOrder.id || o.order_no === currentTvOrder.order_no; });
    if (orderIdx !== -1) {
        transferOrders[orderIdx].status = 'completed';
        setLocalList('transferOrders', transferOrders);
    }

    alert('Transfer başarıyla tamamlandı.');
    bootstrap.Modal.getInstance(document.getElementById('transferValidationModal')).hide();
    updatePendingTransfersView();
    updateDashboard();
}

function renderSimpleOrderDetails(order) {
    var modalEl = document.getElementById('orderModal');
    var titleEl = document.getElementById('orderModalTitle');
    var orderNoInput = document.getElementById('orderNumber');
    var sourceSelect = document.getElementById('orderSourceWarehouse');
    var targetSelect = document.getElementById('orderTargetWarehouse');
    var addSection = document.getElementById('orderModalAddSection');
    var modalFooter = modalEl.querySelector('.modal-footer');
    var orderLinesThActions = document.getElementById('orderLinesThActions');

    if (titleEl) titleEl.textContent = 'Sipariş Detayı';
    if (orderNoInput) orderNoInput.value = order.order_no || order.id;
    
    // Depo seçimlerini ayarla
    sourceSelect.innerHTML = '<option value="' + order.source_warehouse + '">' + order.source_warehouse + '</option>';
    sourceSelect.value = order.source_warehouse;
    sourceSelect.disabled = true;

    targetSelect.innerHTML = '<option value="' + order.target_warehouse + '">' + order.target_warehouse + '</option>';
    targetSelect.value = order.target_warehouse;
    targetSelect.disabled = true;

    if (addSection) addSection.style.display = 'none';
    if (modalFooter) modalFooter.style.display = 'none';
    if (orderLinesThActions) { orderLinesThActions.style.display = 'none'; }

    // Satırları göster
    orderLines = order.lines;
    renderOrderLinesTable();

    var modal = new bootstrap.Modal(modalEl);
    modal.show();

    // Modal kapandığında orijinal haline dönmesi için event ekleyelim (isteğe bağlı)
    modalEl.addEventListener('hidden.bs.modal', function() {
        if (addSection) addSection.style.display = '';
        if (modalFooter) modalFooter.style.display = '';
        if (orderLinesThActions) { orderLinesThActions.style.display = ''; }
        sourceSelect.disabled = false;
        targetSelect.disabled = false;
    }, { once: true });
}

function toggleSelectAllPendingTransfers(checked) {
    document.querySelectorAll('.pending-transfer-check').forEach(function(cb) {
        cb.checked = checked;
    });
}

function toggleHeaderPendingTransfers(headerCb) {
    var checked = headerCb.checked;
    toggleSelectAllPendingTransfers(checked);
}

// Seçili bekleyen transfer siparişlerini toplu onayla
async function approveSelectedPendingTransfers() {
    if (!currentUser) return;
    var checkboxes = Array.from(document.querySelectorAll('.pending-transfer-check:checked'));
    if (checkboxes.length === 0) {
        alert('Lütfen onaylamak için en az bir transfer siparişi seçin.');
        return;
    }
    var orderSet = {};
    checkboxes.forEach(function(cb) {
        orderSet[cb.getAttribute('data-order-no')] = true;
    });
    var orderNos = Object.keys(orderSet);
    var movementsToAccept = stockMovements.filter(function(m) {
        return orderNos.indexOf(m.transfer_order_no || ('TR-' + (m.id || '').toString())) !== -1 &&
               m.transfer_status === 'pending';
    });
    if (movementsToAccept.length === 0) {
        alert('Seçili siparişler için bekleyen transfer bulunamadı.');
        return;
    }
    if (!confirm('Seçili ' + orderNos.length + ' transfer siparişini onaylamak istiyor musunuz?')) return;
    var okCount = 0;
    for (var i = 0; i < movementsToAccept.length; i++) {
        await acceptTransferMovement(movementsToAccept[i], true);
        okCount++;
    }
    alert('Toplam ' + okCount + ' transfer hareketi onaylandı.');
    updateMovementsTable();
    updateDashboard();
    updatePendingTransfersView();
    if (currentSection === 'operations') updateOperationsView();
}

// Stok hareketi düzenle (yönetici / yetkili kullanıcılar) - form modal ile
async function editMovement(movementId) {
    if (!canEditMovements()) {
        alert('Bu işlemi düzenleme yetkiniz yok.');
        return;
    }
    const idx = stockMovements.findIndex(m => String(m.id) === String(movementId));
    if (idx === -1) {
        alert('Hareket bulunamadı.');
        return;
    }
    const m = stockMovements[idx];
    const product = products.find(p => p.barcode === m.product_barcode);

    const idInput = document.getElementById('movementEditId');
    const qtyInput = document.getElementById('movementEditQty');
    const sourceInput = document.getElementById('movementEditSource');
    const targetInput = document.getElementById('movementEditTarget');
    const notesInput = document.getElementById('movementEditNotes');
    const summaryEl = document.getElementById('movementEditSummary');

    if (idInput) idInput.value = m.id;
    if (qtyInput) qtyInput.value = String(m.quantity || 1);
    
    // Kaynak Depo Listesini Doldur
    if (sourceInput) {
        sourceInput.innerHTML = '<option value="">Dış Kaynak / Seçilmedi</option>';
        warehouses.forEach(w => {
            const opt = document.createElement('option');
            opt.value = w.name;
            opt.textContent = w.name;
            sourceInput.appendChild(opt);
        });
        sourceInput.value = m.source_warehouse || '';
    }

    // Hedef Depo / Müşteri Listesini Doldur
    if (targetInput) {
        targetInput.innerHTML = '<option value="">Seçilmedi</option>';
        // Depoları ekle
        warehouses.forEach(w => {
            const opt = document.createElement('option');
            opt.value = w.name;
            opt.textContent = w.name + ' (Depo)';
            targetInput.appendChild(opt);
        });
        // Müşterileri ekle
        customers.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c.name;
            opt.textContent = c.name + ' (Müşteri)';
            targetInput.appendChild(opt);
        });
        targetInput.value = m.target_warehouse || '';
    }

    if (notesInput) notesInput.value = m.notes || '';
    if (summaryEl) {
        const prodName = product ? (product.name || '') : '';
        summaryEl.textContent = (m.movement_type || '') + ' - ' + prodName + ' (' + (m.product_barcode || '') + ')';
    }

    const modalEl = document.getElementById('movementEditModal');
    if (modalEl) {
        const modal = new bootstrap.Modal(modalEl);
        modal.show();
    }
}

async function saveMovementEdit() {
    if (!canEditMovements()) {
        alert('Bu işlemi düzenleme yetkiniz yok.');
        return;
    }
    const idInput = document.getElementById('movementEditId');
    const qtyInput = document.getElementById('movementEditQty');
    const sourceInput = document.getElementById('movementEditSource');
    const targetInput = document.getElementById('movementEditTarget');
    const notesInput = document.getElementById('movementEditNotes');

    const movementId = idInput ? idInput.value : '';
    if (!movementId) {
        alert('Düzenlenecek hareket bilgisi bulunamadı.');
        return;
    }

    const idx = stockMovements.findIndex(m => String(m.id) === String(movementId));
    if (idx === -1) {
        alert('Hareket bulunamadı.');
        return;
    }
    const m = stockMovements[idx];

    const qty = parseInt(qtyInput ? qtyInput.value : '', 10);
    if (!qty || qty <= 0) {
        alert('Geçerli bir miktar girin.');
        return;
    }
    const source = sourceInput ? (sourceInput.value || '') : '';
    const target = targetInput ? (targetInput.value || '') : '';
    const notes = notesInput ? (notesInput.value || '') : '';

    const updated = {
        ...m,
        quantity: qty,
        source_warehouse: source,
        target_warehouse: target,
        notes: notes
    };

    try {
        if (m.id && !String(m.id).startsWith('local-')) {
            const res = await fetch(getApiUrl('tables/StockMovements/' + m.id), {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    quantity: qty,
                    source_warehouse: source,
                    target_warehouse: target,
                    notes: notes
                })
            });
            if (!res.ok) {
                throw new Error('Sunucu güncellenemedi');
            }
        }
    } catch (e) {
        console.error('Hareket güncelleme (sunucu) hatası:', e);
    }

    stockMovements[idx] = updated;
    
    // Yerel listeyi güncelle
    var localList = getLocalList('stockMovements');
    var localIdx = localList.findIndex(sm => String(sm.id) === String(movementId));
    if (localIdx !== -1) {
        localList[localIdx] = updated;
    } else {
        // Eğer yerel listede yoksa (API'den gelmişse ama biz yerelde de tutmak istiyorsak veya yerel listeye eklemek istiyorsak)
        localList.push(updated);
    }
    setLocalList('stockMovements', localList);

    alert('Hareket güncellendi.');
    const modalEl = document.getElementById('movementEditModal');
    if (modalEl) {
        const mInst = bootstrap.Modal.getInstance(modalEl);
        if (mInst) mInst.hide();
    }
    updateMovementsTable();
    updateDashboard();
}

// Stok hareketi sil
async function deleteMovement(movementId, silent) {
    if (!canEditMovements()) {
        if (!silent) alert('Bu işlemi silme yetkiniz yok.');
        return;
    }
    const idx = stockMovements.findIndex(m => String(m.id) === String(movementId));
    if (idx === -1) {
        if (!silent) alert('Hareket bulunamadı.');
        return;
    }
    const m = stockMovements[idx];
    if (!silent && !confirm('Bu stok hareketini silmek istediğinize emin misiniz?\n\n' +
        (m.movement_type || '') + ' - ' + (m.product_barcode || '') + ' - ' + (m.quantity || '') )) {
        return;
    }

    try {
        if (m.id && !String(m.id).startsWith('local-')) {
            const res = await fetch(getApiUrl('tables/StockMovements/' + m.id), { method: 'DELETE' });
            if (!res.ok) {
                throw new Error('Sunucu silme hatası');
            }
        }
    } catch (e) {
        console.error('Hareket silme (sunucu) hatası:', e);
    }

    // Yerel listeden kaldır
    stockMovements.splice(idx, 1);
    const localList = getLocalList('stockMovements').filter(sm => String(sm.id) !== String(movementId));
    setLocalList('stockMovements', localList);

    if (!silent) {
        alert('Hareket silindi.');
        updateMovementsTable();
        updateDashboard();
    }
}

// Raporlar bölümünü güncelle
function updateReportsView() {
    updateCharts();
    populateReportSelects();
}

// Grafikleri güncelle
function updateCharts() {
    updateStockChart();
    updateMovementChart();
}

// Stok grafiği
function updateStockChart() {
    const ctx = document.getElementById('stockChart')?.getContext('2d');
    if (!ctx) return;

    // Kategori bazlı stok durumu
    const categoryMap = {};
    products.forEach(product => {
        const cat = product.category || 'Diğer';
        const stock = calculateCurrentStock(product.barcode);
        if (!categoryMap[cat]) categoryMap[cat] = 0;
        categoryMap[cat] += stock;
    });

    const stockData = Object.entries(categoryMap)
        .filter(([, value]) => value > 0)
        .map(([label, value]) => ({ label, value }));

    new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: stockData.map(item => item.label),
            datasets: [{
                data: stockData.map(item => item.value),
                backgroundColor: [
                    '#007bff', '#28a745', '#ffc107', '#dc3545', '#6c757d',
                    '#17a2b8', '#343a40', '#6610f2', '#fd7e14', '#20c997'
                ]
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom'
                }
            }
        }
    });
}

// Hareket grafiği
function updateMovementChart() {
    const ctx = document.getElementById('movementChart')?.getContext('2d');
    if (!ctx) return;

    // Hareket türüne göre dağılım (yeni ve eski isimleri birleştir)
    const stokGirisi = stockMovements.filter(m => m.movement_type === 'Stok Girişi' || m.movement_type === 'Giriş').length;
    const depoTransferi = stockMovements.filter(m => m.movement_type === 'Depo Transferi' || m.movement_type === 'Sevk').length;
    const musteriCikisi = stockMovements.filter(m => m.movement_type === 'Müşteri Çıkışı' || m.movement_type === 'Çıkış').length;

    const movementTypes = {
        'Stok Girişi': stokGirisi,
        'Depo Transferi': depoTransferi,
        'Müşteri Çıkışı': musteriCikisi
    };

    new Chart(ctx, {
        type: 'bar',
        data: {
            labels: Object.keys(movementTypes),
            datasets: [{
                label: 'Hareket Sayısı',
                data: Object.values(movementTypes),
                backgroundColor: ['#28a745', '#ffc107', '#dc3545']
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    beginAtZero: true
                }
            }
        }
    });
}

// Rapor select'lerini doldur
function populateReportSelects() {
    const warehouseSelect = document.getElementById('reportWarehouse');
    if (warehouseSelect) {
        warehouseSelect.innerHTML = '<option value="">Tüm Depolar</option>';
        warehouses.forEach(warehouse => {
            const option = document.createElement('option');
            option.value = warehouse.name;
            option.textContent = warehouse.name;
            warehouseSelect.appendChild(option);
        });
    }
}

// Rapor oluştur
function generateReport() {
    const startDate = document.getElementById('reportStartDate').value;
    const endDate = document.getElementById('reportEndDate').value;
    const warehouse = document.getElementById('reportWarehouse').value;

    // Filtreleme mantığı
    let filteredMovements = [...stockMovements];

    if (startDate) {
        filteredMovements = filteredMovements.filter(m => 
            new Date(m.movement_date) >= new Date(startDate)
        );
    }

    if (endDate) {
        filteredMovements = filteredMovements.filter(m => 
            new Date(m.movement_date) <= new Date(endDate)
        );
    }

    if (warehouse) {
        filteredMovements = filteredMovements.filter(m => 
            m.source_warehouse === warehouse || m.target_warehouse === warehouse
        );
    }

    const container = document.getElementById('reportResult');
    if (!container) return;

    const rangeText = (startDate || 'Tümü') + ' - ' + (endDate || 'Tümü');
    const warehouseText = warehouse || 'Tümü';

    const rowsHtml = filteredMovements.map(m => {
        const product = products.find(p => p.barcode === m.product_barcode);
        const name = product ? product.name : 'Bilinmeyen Ürün';
        const unit = product ? (product.unit || 'adet') : 'adet';
        const dateStr = new Date(m.movement_date).toLocaleString('tr-TR');
        return `
            <tr>
                <td>${m.movement_type}</td>
                <td>${name}</td>
                <td>${m.quantity} ${unit}</td>
                <td>${m.source_warehouse || ''}</td>
                <td>${m.target_warehouse || ''}</td>
                <td>${dateStr}</td>
            </tr>
        `;
    }).join('');

    container.innerHTML = `
        <div class="mb-2 small text-muted">
            Tarih Aralığı: <strong>${rangeText}</strong> |
            Depo: <strong>${warehouseText}</strong> |
            Toplam Hareket: <strong>${filteredMovements.length}</strong>
        </div>
        <div class="table-responsive" style="max-height: 400px; overflow-y: auto;">
            <table class="table table-sm table-striped mb-0">
                <thead>
                    <tr>
                        <th>İşlem</th>
                        <th>Ürün</th>
                        <th>Miktar</th>
                        <th>Kaynak</th>
                        <th>Hedef</th>
                        <th>Tarih</th>
                    </tr>
                </thead>
                <tbody>
                    ${rowsHtml || '<tr><td colspan="6" class="text-center text-muted">Bu kriterlere uygun hareket bulunamadı</td></tr>'}
                </tbody>
            </table>
        </div>
    `;
}

// PDF raporu indir (yeni pencerede açılır)
function downloadReportPdf() {
    const startDate = document.getElementById('reportStartDate').value;
    const endDate = document.getElementById('reportEndDate').value;
    const warehouse = document.getElementById('reportWarehouse').value;

    let filteredMovements = [...stockMovements];

    if (startDate) {
        filteredMovements = filteredMovements.filter(m => 
            new Date(m.movement_date) >= new Date(startDate)
        );
    }

    if (endDate) {
        filteredMovements = filteredMovements.filter(m => 
            new Date(m.movement_date) <= new Date(endDate)
        );
    }

    if (warehouse) {
        filteredMovements = filteredMovements.filter(m => 
            m.source_warehouse === warehouse || m.target_warehouse === warehouse
        );
    }

    const win = window.open('', '_blank');
    if (!win) {
        alert('Tarayıcı yeni pencere açmayı engelledi. Lütfen popup izni verin.');
        return;
    }

    const rangeText = (startDate || 'Tümü') + ' - ' + (endDate || 'Tümü');
    const warehouseText = warehouse || 'Tümü';

    const rowsHtml = filteredMovements.map(m => {
        const product = products.find(p => p.barcode === m.product_barcode);
        const name = product ? product.name : 'Bilinmeyen Ürün';
        const unit = product ? (product.unit || 'adet') : 'adet';
        const dateStr = new Date(m.movement_date).toLocaleString('tr-TR');
        return `
            <tr>
                <td>${m.movement_type}</td>
                <td>${name}</td>
                <td>${m.quantity} ${unit}</td>
                <td>${m.source_warehouse || ''}</td>
                <td>${m.target_warehouse || ''}</td>
                <td>${dateStr}</td>
            </tr>
        `;
    }).join('');

    win.document.write(`
        <!doctype html>
        <html lang="tr">
        <head>
            <meta charset="utf-8">
            <title>Stok Raporu</title>
            <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
            <style>
                body { padding: 20px; font-size: 12px; }
                h3 { margin-bottom: 0; }
                .meta { font-size: 11px; color: #666; margin-bottom: 10px; }
                table { font-size: 11px; }
            </style>
        </head>
        <body>
            <h3>Stok Hareket Raporu</h3>
            <div class="meta">
                Tarih Aralığı: <strong>${rangeText}</strong><br>
                Depo: <strong>${warehouseText}</strong><br>
                Toplam Hareket: <strong>${filteredMovements.length}</strong>
            </div>
            <div class="d-flex justify-content-end mb-2">
                <button onclick="window.print()" class="btn btn-sm btn-outline-primary">
                    <i class="fas fa-file-pdf me-1"></i>PDF Olarak Yazdır
                </button>
            </div>
            <table class="table table-bordered table-sm">
                <thead>
                    <tr>
                        <th>İşlem</th>
                        <th>Ürün</th>
                        <th>Miktar</th>
                        <th>Kaynak</th>
                        <th>Hedef</th>
                        <th>Tarih</th>
                    </tr>
                </thead>
                <tbody>
                    ${rowsHtml || '<tr><td colspan="6" class="text-center text-muted">Bu kriterlere uygun hareket bulunamadı</td></tr>'}
                </tbody>
            </table>
        </body>
        </html>
    `);
    win.document.close();
    win.focus();
}

// Yönetim bölümünü güncelle
function updateManagementView() {
    // Yönetim bölümü için özel güncellemeler
}

// Kullanıcı yönetimi bölümünü güncelle
function updateUserManagementView() {
    // "Yeni Kullanıcı" butonunu sadece admin için göster
    const btnAddUser = document.getElementById('btnAddNewUser');
    if (btnAddUser) {
        btnAddUser.style.display = currentUser?.role === 'admin' ? '' : 'none';
    }
    
    updateUsersTable();
}

// Kullanıcı yönetimi göster
function showUserManagement() {
    // Sadece admin ve manager erişebilir
    if (!canAccessUserManagement()) {
        alert('Kullanıcı yönetimine erişim yetkiniz bulunmamaktadır.\nBu sayfaya sadece Yönetici ve Müdür erişebilir.');
        return;
    }
    showSection('userManagement');
}

// Kullanıcı modal göster
function showUserModal() {
    // Sadece admin yeni kullanıcı ekleyebilir
    if (currentUser?.role !== 'admin') {
        alert('Yeni kullanıcı ekleme yetkisi sadece Yöneticilere aittir.');
        return;
    }
    
    document.getElementById('userModalTitle').textContent = 'Yeni Kullanıcı';
    document.getElementById('userForm').reset();
    editingUserId = null;
    
    // Yeni kullanıcılar varsayılan olarak pasif olacak
    document.getElementById('userStatus').value = 'inactive';
    
    // Bağlı depo seçimi
    populateUserWarehouseSelect('');
    
    // Rol değişikliği event listener'ı
    const roleSelect = document.getElementById('userRole');
    roleSelect.onchange = onUserRoleChange;
    
    // Varsayılan izinleri ayarla
    onUserRoleChange();
    
    const modal = new bootstrap.Modal(document.getElementById('userModal'));
    modal.show();
}

// Kullanıcı düzenle
function editUser(id) {
    // Sadece admin düzenleyebilir
    if (currentUser?.role !== 'admin') {
        alert('Kullanıcı düzenleme yetkisi sadece Yöneticilere aittir.');
        return;
    }
    
    const target = users.find(u => u.id === id) || (JSON.parse(localStorage.getItem('users') || '[]')).find(u => u.id === id);
    if (!target) {
        alert('Kullanıcı bulunamadı.');
        return;
    }
    editingUserId = id;
    document.getElementById('userModalTitle').textContent = 'Kullanıcıyı Düzenle';
    document.getElementById('userUsername').value = target.username || '';
    document.getElementById('userFullName').value = target.full_name || '';
    document.getElementById('userEmail').value = target.email || '';
    document.getElementById('userPassword').value = ''; 
    document.getElementById('userRole').value = target.role || '';
    document.getElementById('userStatus').value = target.status || 'active';
    
    // Bağlı depo (varsa)
    populateUserWarehouseSelect(target.warehouse_name || target.warehouse || '');
    
    // Rol değişikliği event listener'ı
    const roleSelect = document.getElementById('userRole');
    roleSelect.onchange = onUserRoleChange;
    
    // Kullanıcının mevcut izinlerini yükle
    const perms = target.permissions || defaultPermissions[target.role] || {};
    document.getElementById('permDashboard').checked = perms.dashboard !== false;
    document.getElementById('permOperations').checked = perms.operations !== false;
    document.getElementById('permReports').checked = perms.reports === true;
    document.getElementById('permManagement').checked = perms.management === true;
    const permEditMovements = document.getElementById('permEditMovements');
    if (permEditMovements) {
        permEditMovements.checked = perms.editMovements === true;
    }

    const permApproveDeficiency = document.getElementById('permApproveDeficiency');
    if (permApproveDeficiency) {
        permApproveDeficiency.checked = perms.approveDeficiency === true;
    }
    
    // Kullanıcı yönetimi izni (rol bazlı)
    const permUserMgmt = document.getElementById('permUserManagement');
    if (target.role === 'admin' || target.role === 'manager') {
        permUserMgmt.disabled = false;
        permUserMgmt.checked = perms.userManagement !== false;
    } else {
        permUserMgmt.disabled = true;
        permUserMgmt.checked = false;
    }
    
    const modal = new bootstrap.Modal(document.getElementById('userModal'));
    modal.show();
}

// Kullanıcı sil
async function deleteUser(id) {
    // Sadece admin silebilir
    if (currentUser?.role !== 'admin') {
        alert('Kullanıcı silme yetkisi sadece Yöneticilere aittir.');
        return;
    }
    
    const confirmDelete = confirm('Kullanıcıyı silmek istediğinize emin misiniz?');
    if (!confirmDelete) return;
    try {
        if (String(id).startsWith('local-')) {
            const localUsers = JSON.parse(localStorage.getItem('users') || '[]').filter(u => u.id !== id);
            localStorage.setItem('users', JSON.stringify(localUsers));
            users = users.filter(u => u.id !== id);
            updateUsersTable();
            alert('Kullanıcı silindi (yerel).');
            return;
        }
        const response = await fetch(getApiUrl('tables/Users/' + id), { method: 'DELETE' });
        if (response.ok) {
            users = users.filter(u => u.id !== id);
            updateUsersTable();
            alert('Kullanıcı silindi.');
        } else {
            const localUsers = JSON.parse(localStorage.getItem('users') || '[]');
            if (localUsers.length === 0) {
                localUsers.push(...users);
            }
            const updatedLocal = localUsers.filter(u => String(u.id) !== String(id));
            localStorage.setItem('users', JSON.stringify(updatedLocal));
            users = users.filter(u => String(u.id) !== String(id));
            updateUsersTable();
            alert('Kullanıcı silindi (yerel).');
        }
    } catch (error) {
        const localUsers = JSON.parse(localStorage.getItem('users') || '[]');
        if (localUsers.length === 0) {
            localUsers.push(...users);
        }
        const updatedLocal = localUsers.filter(u => String(u.id) !== String(id));
        localStorage.setItem('users', JSON.stringify(updatedLocal));
        users = users.filter(u => String(u.id) !== String(id));
        updateUsersTable();
        alert('Kullanıcı silindi (yerel).');
    }
}

// İlk admin (admin/password) kaldır: yönetici olarak yeni kullanıcı eklendiğinde bir daha admin ile giriş yapılamaz
async function replaceInitialAdmin() {
    try {
        localStorage.setItem(STORAGE_KEY_INITIAL_ADMIN_REPLACED, 'true');

        var adminUser = users.find(function(u) { return u.username === 'admin'; });
        var adminId = adminUser && adminUser.id ? adminUser.id : null;

        users = users.filter(function(u) { return u.username !== 'admin'; });

        var localUsers = JSON.parse(localStorage.getItem('users') || '[]');
        localUsers = localUsers.filter(function(u) { return u.username !== 'admin'; });
        localStorage.setItem('users', JSON.stringify(localUsers));

        if (adminId && !String(adminId).startsWith('local-')) {
            try {
                await fetch(getApiUrl('tables/Users/' + adminId), { method: 'DELETE' });
            } catch (e) {
                console.warn('Admin kullanıcısı API\'den silinemedi:', e);
            }
        }
    } catch (error) {
        console.error('İlk admin kaldırılırken hata:', error);
    }
}

// Kullanıcı kaydet
async function saveUser() {
    const role = document.getElementById('userRole').value;
    
    // Sayfa erişim izinlerini topla
    const permissions = {
        dashboard: document.getElementById('permDashboard').checked,
        operations: document.getElementById('permOperations').checked,
        reports: document.getElementById('permReports').checked,
        management: document.getElementById('permManagement').checked,
        userManagement: (role === 'admin' || role === 'manager') ? document.getElementById('permUserManagement').checked : false,
        editMovements: document.getElementById('permEditMovements').checked,
        approveDeficiency: document.getElementById('permApproveDeficiency').checked
    };
    
    const formData = {
        username: document.getElementById('userUsername').value,
        full_name: document.getElementById('userFullName').value,
        email: document.getElementById('userEmail').value,
        password: document.getElementById('userPassword').value,
        role: role,
        status: document.getElementById('userStatus').value,
        warehouse_name: (document.getElementById('userWarehouse') && document.getElementById('userWarehouse').value) || '',
        permissions: permissions,
        created_at: new Date().toISOString()
    };

    // Validasyon
    if (editingUserId) {
        if (!formData.username || !formData.full_name || !formData.email || !formData.role) {
            alert('Lütfen zorunlu alanları doldurun.');
            return;
        }
        // Şifre alanı boş ise güncelleme sırasında göndermeyelim
        if (!formData.password) {
            delete formData.password;
        }
        // Benzersizlik (kendi kaydı hariç)
        const existingUsers = users.length > 0 ? users : JSON.parse(localStorage.getItem('users') || '[]');
        if (existingUsers.some(u => u.username === formData.username && String(u.id) !== String(editingUserId))) {
            alert('Bu kullanıcı adı başka bir kullanıcı tarafından kullanılıyor.');
            return;
        }
    } else {
        if (!formData.username || !formData.full_name || !formData.email || !formData.password || !formData.role) {
            alert('Lütfen tüm zorunlu alanları doldurun.');
            return;
        }
        // Kullanıcı adı benzersizlik kontrolü (mevcut liste + LocalStorage)
        const existingUsers = users.length > 0 ? users : JSON.parse(localStorage.getItem('users') || '[]');
        if (existingUsers.some(u => u.username === formData.username)) {
            alert('Bu kullanıcı adı zaten mevcut.');
            return;
        }
    }

    try {
        if (editingUserId) {
            // Güncelleme
            if (String(editingUserId).startsWith('local-')) {
                const localUsers = JSON.parse(localStorage.getItem('users') || '[]');
                const idxLocal = localUsers.findIndex(u => u.id === editingUserId);
                if (idxLocal !== -1) {
                    localUsers[idxLocal] = { ...localUsers[idxLocal], ...formData };
                    localStorage.setItem('users', JSON.stringify(localUsers));
                }
                const idxUsers = users.findIndex(u => u.id === editingUserId);
                if (idxUsers !== -1) {
                    users[idxUsers] = { ...users[idxUsers], ...formData };
                }
                alert('Kullanıcı güncellendi (yerel).');
                bootstrap.Modal.getInstance(document.getElementById('userModal')).hide();
                editingUserId = null;
                updateUsersTable();
                return;
            } else {
                const response = await fetch(getApiUrl('tables/Users/' + editingUserId), {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(formData)
                });
                if (response.ok) {
                    let updated = null;
                    try { updated = await response.json(); } catch (e) { updated = null; }
                    const idx = users.findIndex(u => u.id === editingUserId);
                    if (idx !== -1) {
                        users[idx] = updated ? updated : { ...users[idx], ...formData };
                    }
                    alert('Kullanıcı güncellendi.');
                    bootstrap.Modal.getInstance(document.getElementById('userModal')).hide();
                    editingUserId = null;
                    updateUsersTable();
                    return;
                } else {
                    const localUsers = JSON.parse(localStorage.getItem('users') || '[]');
                    if (localUsers.length === 0) {
                        localUsers.push(...users);
                    }
                    const idxLocal = localUsers.findIndex(u => String(u.id) === String(editingUserId));
                    if (idxLocal !== -1) {
                        localUsers[idxLocal] = { ...localUsers[idxLocal], ...formData };
                    } else {
                        const original = users.find(u => String(u.id) === String(editingUserId)) || { id: editingUserId };
                        localUsers.push({ ...original, ...formData });
                    }
                    localStorage.setItem('users', JSON.stringify(localUsers));
                    const idxUsers = users.findIndex(u => String(u.id) === String(editingUserId));
                    if (idxUsers !== -1) {
                        users[idxUsers] = { ...users[idxUsers], ...formData };
                    }
                    alert('Kullanıcı güncellendi (yerel).');
                    bootstrap.Modal.getInstance(document.getElementById('userModal')).hide();
                    editingUserId = null;
                    updateUsersTable();
                    return;
                }
            }
        } else {
            var isYonetici = formData.role === 'admin' || formData.role === 'manager';
            if (isYonetici) {
                formData.status = 'active';
            } else if (!formData.status) {
                formData.status = 'inactive';
            }
            const response = await fetch(getApiUrl('tables/Users'), {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(formData)
            });

            if (response.ok) {
                const newUser = await response.json();
                users.push(newUser);
                
                if (isYonetici) {
                    await replaceInitialAdmin();
                }
                
                alert('Kullanıcı başarıyla eklendi.');
                
                bootstrap.Modal.getInstance(document.getElementById('userModal')).hide();
                
                updateUsersTable();
            } else {
                var statusNew = (formData.role === 'admin' || formData.role === 'manager') ? 'active' : (formData.status || 'inactive');
                const newUser = {
                    id: 'local-' + Date.now(),
                    last_login: null,
                    status: statusNew,
                    ...formData
                };
                const localUsers = JSON.parse(localStorage.getItem('users') || '[]');
                localUsers.push(newUser);
                localStorage.setItem('users', JSON.stringify(localUsers));
                users.push(newUser);
                
                if (formData.role === 'admin' || formData.role === 'manager') {
                    await replaceInitialAdmin();
                }
                
                alert('Kullanıcı başarıyla eklendi (yerel kayıt).');
                
                bootstrap.Modal.getInstance(document.getElementById('userModal')).hide();
                updateUsersTable();
            }
        }
    } catch (error) {
        console.error('Kullanıcı kaydetme/güncelleme hatası:', error);
        if (!editingUserId) {
            var statusNew = (formData.role === 'admin' || formData.role === 'manager') ? 'active' : (formData.status || 'inactive');
            const newUser = {
                id: 'local-' + Date.now(),
                last_login: null,
                status: statusNew,
                ...formData
            };
            const localUsers = JSON.parse(localStorage.getItem('users') || '[]');
            localUsers.push(newUser);
            localStorage.setItem('users', JSON.stringify(localUsers));
            users.push(newUser);
            
            if (formData.role === 'admin' || formData.role === 'manager') {
                await replaceInitialAdmin();
            }
            
            alert('Kullanıcı başarıyla eklendi (yerel kayıt).');
            
            bootstrap.Modal.getInstance(document.getElementById('userModal')).hide();
            updateUsersTable();
        } else {
            const localUsers = JSON.parse(localStorage.getItem('users') || '[]');
            if (localUsers.length === 0) {
                localUsers.push(...users);
            }
            const idxLocal = localUsers.findIndex(u => String(u.id) === String(editingUserId));
            if (idxLocal !== -1) {
                localUsers[idxLocal] = { ...localUsers[idxLocal], ...formData };
            } else if (editingUserId) {
                const original = users.find(u => String(u.id) === String(editingUserId)) || { id: editingUserId };
                localUsers.push({ ...original, ...formData });
            }
            localStorage.setItem('users', JSON.stringify(localUsers));
            const idxUsers = users.findIndex(u => String(u.id) === String(editingUserId));
            if (idxUsers !== -1) {
                users[idxUsers] = { ...users[idxUsers], ...formData };
            }
            alert('Kullanıcı güncellendi (yerel).');
            bootstrap.Modal.getInstance(document.getElementById('userModal')).hide();
            editingUserId = null;
            updateUsersTable();
        }
    }
}

// Kullanıcı tablosunu güncelle
function updateUsersTable() {
    const tbody = document.getElementById('usersTableBody');
    if (!tbody) return;

    tbody.innerHTML = '';
    
    if (users.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">Henüz kullanıcı bulunmuyor</td></tr>';
        return;
    }

    // Sadece admin düzenleme/silme yapabilir, admin + müdür hareket görebilir
    const isAdmin = currentUser?.role === 'admin';
    const canSeeActivity = currentUser && (currentUser.role === 'admin' || currentUser.role === 'manager');

    users.forEach(user => {
        const row = document.createElement('tr');
        
        const roleClass = `role-${user.role}`;
        const statusClass = user.status === 'active' ? 'user-status-active' : 'user-status-inactive';
        const statusText = user.status === 'active' ? 'Aktif' : 'Pasif';
        
        // Son giriş bilgisi (tarih ve saat)
        let lastLoginText = 'Hiç giriş yapmadı';
        if (user.last_login) {
            const loginDate = new Date(user.last_login);
            lastLoginText = loginDate.toLocaleDateString('tr-TR') + ' ' + loginDate.toLocaleTimeString('tr-TR', {hour: '2-digit', minute: '2-digit'});
        }
        
        // İzin özeti
        const perms = user.permissions || {};
        let permBadges = '';
        if (perms.dashboard) permBadges += '<span class="badge bg-primary me-1" title="Dashboard">D</span>';
        if (perms.operations) permBadges += '<span class="badge bg-success me-1" title="Stok İşlemleri">S</span>';
        if (perms.reports) permBadges += '<span class="badge bg-info me-1" title="Raporlar">R</span>';
        if (perms.management) permBadges += '<span class="badge bg-secondary me-1" title="Yönetim">Y</span>';
        if (perms.userManagement) permBadges += '<span class="badge bg-danger me-1" title="Kullanıcı Yönetimi">K</span>';
        if (!permBadges) permBadges = '<span class="text-muted">-</span>';
        
        // İşlem butonları
        let actionButtons = '';
        const activityButton = canSeeActivity
            ? `<button class="btn btn-outline-secondary" onclick="showUserActivity('${user.id}')" title="Hareketleri Gör">
                    <i class="fas fa-list"></i>
               </button>`
            : '';

        if (isAdmin) {
            actionButtons = `
                <div class="btn-group btn-group-sm">
                    <button class="btn btn-outline-primary" onclick="editUser('${user.id}')" title="Düzenle">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn btn-outline-danger" onclick="deleteUser('${user.id}')" title="Sil">
                        <i class="fas fa-trash"></i>
                    </button>
                    ${activityButton}
                </div>
            `;
        } else if (canSeeActivity) {
            actionButtons = `
                <div class="btn-group btn-group-sm">
                    ${activityButton}
                </div>
            `;
        } else {
            actionButtons = '<span class="text-muted">-</span>';
        }
        
        row.innerHTML = `
            <td><strong>${user.username}</strong></td>
            <td>${user.full_name}</td>
            <td>${user.email}</td>
            <td>
                <span class="badge user-role-badge ${roleClass}">
                    ${getRoleName(user.role)}
                </span>
            </td>
            <td>${user.warehouse_name || user.warehouse || '-'}</td>
            <td class="${statusClass}">${statusText}</td>
            <td><small>${lastLoginText}</small></td>
            <td>${actionButtons}</td>
        `;
        
        tbody.appendChild(row);
    });
}

// Rol adını getir
function getRoleName(role) {
    const roleNames = {
        'admin': 'Yönetici',
        'manager': 'Müdür',
        'operator': 'Operatör',
        'viewer': 'Görüntüleyici'
    };
    return roleNames[role] || role;
}

// Kullanıcı profilini göster
function showUserProfile() {
    if (!currentUser) {
        alert('Lütfen giriş yapın.');
        return;
    }

    const roleName = getRoleName(currentUser.role);
    const lastLogin = currentUser.last_login ? new Date(currentUser.last_login).toLocaleString() : 'Hiç giriş yapılmamış';
    
    alert(`
Kullanıcı Profili
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
👤 Kullanıcı Adı: ${currentUser.username}
📋 Ad Soyad: ${currentUser.full_name}
📧 E-posta: ${currentUser.email}
🎯 Rol: ${roleName}
📊 Durum: ${currentUser.status === 'active' ? 'Aktif' : 'Pasif'}
🕒 Son Giriş: ${lastLogin}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    `);
}

// Belirli bir kullanıcının stok hareketlerini göster (yönetici / müdür)
function showUserActivity(userId) {
    if (!canAccessUserManagement()) {
        alert('Kullanıcı hareketlerini görüntüleme yetkiniz bulunmamaktadır.');
        return;
    }
    const target = users.find(u => String(u.id) === String(userId));
    if (!target) {
        alert('Kullanıcı bulunamadı.');
        return;
    }

    const userLabel = target.full_name || target.username || ('Kullanıcı ' + userId);

    // Modal başlığını güncelle
    const titleEl = document.getElementById('userActivityTitle');
    if (titleEl) {
        titleEl.textContent = userLabel + ' - Hareketler';
    }

    // Filtreleri ve tabloyu oluştur
    function renderUserActivity() {
        const tbody = document.getElementById('userActivityTableBody');
        if (!tbody) return;

        const allMovements = stockMovements || [];
        const startInput = document.getElementById('activityFilterStart');
        const endInput = document.getElementById('activityFilterEnd');
        const typeSelect = document.getElementById('activityFilterType');

        const startDate = startInput && startInput.value ? new Date(startInput.value) : null;
        const endDate = endInput && endInput.value ? new Date(endInput.value) : null;
        const typeFilter = typeSelect ? typeSelect.value : '';

        const filtered = allMovements.filter(function(m) {
            const created = String(m.created_by);
            if (created !== String(userId) && created !== String(target.username || '')) {
                return false;
            }

            const d = new Date(m.movement_date);
            if (startDate && d < startDate) return false;
            if (endDate) {
                const endPlus = new Date(endDate);
                endPlus.setDate(endPlus.getDate() + 1);
                if (d >= endPlus) return false;
            }
            if (typeFilter && m.movement_type !== typeFilter) return false;
            return true;
        }).sort(function(a, b) {
            return new Date(b.movement_date) - new Date(a.movement_date);
        });

        if (!filtered.length) {
            tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">Bu kullanıcıya ait hareket bulunamadı</td></tr>';
            return;
        }

        tbody.innerHTML = filtered.map(function(m) {
            const p = products.find(function(x) { return x.barcode === m.product_barcode; });
            const productName = p ? p.name : 'Bilinmeyen Ürün';
            const unit = p ? (p.unit || 'adet') : 'adet';
            const dateStr = new Date(m.movement_date).toLocaleString('tr-TR');

            const badgeClass = (m.movement_type === 'Stok Girişi' || m.movement_type === 'Giriş')
                ? 'success'
                : (m.movement_type === 'Depo Transferi' || m.movement_type === 'Sevk')
                    ? 'warning'
                    : 'danger';

            return '<tr>' +
                '<td><span class="badge bg-' + badgeClass + '">' + m.movement_type + '</span></td>' +
                '<td>' + productName + '</td>' +
                '<td>' + m.quantity + ' ' + unit + '</td>' +
                '<td>' + (m.source_warehouse || '-') + '</td>' +
                '<td>' + (m.target_warehouse || '-') + '</td>' +
                '<td><small>' + dateStr + '</small></td>' +
            '</tr>';
        }).join('');
    }

    // Filtre event'leri
    const btnRefresh = document.getElementById('btnUserActivityRefresh');
    if (btnRefresh) {
        btnRefresh.onclick = renderUserActivity;
    }
    const startInput = document.getElementById('activityFilterStart');
    const endInput = document.getElementById('activityFilterEnd');
    const typeSelect = document.getElementById('activityFilterType');
    if (startInput) startInput.onchange = renderUserActivity;
    if (endInput) endInput.onchange = renderUserActivity;
    if (typeSelect) typeSelect.onchange = renderUserActivity;

    // İlk yükleme
    renderUserActivity();

    // Modalı aç
    const modalEl = document.getElementById('userActivityModal');
    if (modalEl) {
        const modal = new bootstrap.Modal(modalEl);
        modal.show();
    }
}

// Yönetim modal göster
function showManagementModal(type) {
    if (!currentUser) {
        alert('Lütfen giriş yapın.');
        return;
    }

    switch (type) {
        case 'product':
            openProductEditModal(null);
            break;
            
        case 'warehouse':
            const warehouseName = prompt('Depo adı:');
            const warehouseLocation = prompt('Lokasyon:');
            const warehouseManager = prompt('Sorumlu:');
            
            if (warehouseName) {
                addNewWarehouse({
                    name: warehouseName,
                    location: warehouseLocation || 'Belirtilmedi',
                    manager: warehouseManager || 'Belirtilmedi'
                });
            }
            break;
            
        case 'customer':
            openCustomerEditModal(null);
            break;
    }
}

// Yeni ürün ekle
async function addNewProduct(productData, options = {}) {
    const silent = !!options.silent;
    try {
        const response = await fetch(getApiUrl('tables/Products'), {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(productData)
        });

        if (response.ok) {
            const newProduct = await response.json();
            products = mergeByKey([...products, newProduct], [], (p) => p?.barcode);
            // yerel yedeğe de yaz
            setLocalList('products', mergeByKey([...getLocalList('products'), newProduct], [], (p) => p?.barcode));
            if (!silent) alert('Ürün başarıyla eklendi.');
            updateDashboard();
            return { ok: true, record: newProduct, stored: 'remote' };
        } else {
            // Remote olmazsa yerel kaydet
            const localRecord = { ...productData, id: productData.id || ('local-' + Date.now()) };
            products = mergeByKey([...products, localRecord], [], (p) => p?.barcode);
            setLocalList('products', mergeByKey([...getLocalList('products'), localRecord], [], (p) => p?.barcode));
            if (!silent) alert('Ürün eklendi (yerel kayıt).');
            updateDashboard();
            return { ok: true, record: localRecord, stored: 'local' };
        }
    } catch (error) {
        console.error('Ürün ekleme hatası:', error);
        const localRecord = { ...productData, id: productData.id || ('local-' + Date.now()) };
        products = mergeByKey([...products, localRecord], [], (p) => p?.barcode);
        setLocalList('products', mergeByKey([...getLocalList('products'), localRecord], [], (p) => p?.barcode));
        if (!silent) alert('Ürün eklendi (yerel kayıt).');
        updateDashboard();
        return { ok: true, record: localRecord, stored: 'local' };
    }
}

// Belirli barkod için stoğu verilen değere ayarla (fark kadar düzeltme hareketi oluşturur)
async function adjustStockByBarcode(barcode, newStock, options = {}) {
    const silent = !!options.silent;
    const targetWarehouseName = options.targetWarehouse || null;
    if (!currentUser) {
        if (!silent) alert('Lütfen önce giriş yapın.');
        return { ok: false };
    }
    if (!barcode) {
        if (!silent) alert('Geçersiz barkod.');
        return { ok: false };
    }
    const barcodeStr = String(barcode);
    const product = products.find(p => String(p.barcode) === barcodeStr);
    if (!product) {
        if (!silent) alert('Ürün bulunamadı.');
        return { ok: false };
    }
    
    // Eğer belirli bir depo belirtilmişse, o depodaki stoku hesapla
    let current;
    if (targetWarehouseName) {
        current = calculateStockInWarehouse(barcode, targetWarehouseName);
    } else {
        current = calculateCurrentStock(barcode);
    }
    
    const target = parseInt(newStock, 10);
    if (isNaN(target)) {
        if (!silent) alert('Geçersiz stok değeri.');
        return { ok: false };
    }
    const diff = target - current;
    if (diff === 0) {
        if (!silent) alert('Stok zaten bu değerde.');
        return { ok: true, changed: false };
    }

    const movementType = diff > 0 ? 'Stok Girişi' : 'Müşteri Çıkışı';
    const qty = Math.abs(diff);

    // Kaynak / hedef depo alanlarını kullanıcı beklentisine göre ayarla
    let sourceWarehouseValue;
    let targetWarehouseValue;

    if (movementType === 'Stok Girişi') {
        // Toplu ürün yükleme sırasında seçilen depo varsa, hedef depo olarak kullan
        if (targetWarehouseName) {
            sourceWarehouseValue = 'Dış Kaynak';
            targetWarehouseValue = targetWarehouseName;
        } else {
            sourceWarehouseValue = 'Dış Kaynak';
            targetWarehouseValue = 'Stok Düzeltme';
        }
    } else {
        // Çıkış işlemlerinde kaynağı depo, hedefi dış kaynak gibi göster
        sourceWarehouseValue = targetWarehouseName || 'Stok Düzeltme';
        targetWarehouseValue = 'Dış Kaynak';
    }

    const movement = {
        movement_type: movementType,
        product_barcode: barcode,
        quantity: qty,
        source_warehouse: sourceWarehouseValue,
        target_warehouse: targetWarehouseValue,
        movement_date: new Date().toISOString(),
        created_by: currentUser.id || currentUser.username,
        notes: 'Hızlı düzenlemeden stok düzeltme'
    };

    try {
        const response = await fetch(getApiUrl('tables/StockMovements'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(movement)
        });
        if (response.ok) {
            const rec = await response.json();
            stockMovements.push(rec);
        } else {
            throw new Error('Sunucuya kaydedilemedi');
        }
    } catch (e) {
        console.error('Stok düzeltme hatası:', e);
        // Yerelde kayıt oluştur
        const localRec = { ...movement, id: 'local-' + Date.now() };
        stockMovements.push(localRec);
        const localList = getLocalList('stockMovements');
        localList.push(localRec);
        setLocalList('stockMovements', localList);
    }

    if (!silent) alert('Stok başarıyla düzeltildi.');
    updateDashboard();
    return { ok: true, changed: true };
}

// Ürün güncelle (barkoda göre)
async function updateProductByBarcode(barcode, updates, options = {}) {
    const silent = !!options.silent;
    if (!barcode) {
        if (!silent) alert('Geçersiz barkod.');
        return { ok: false };
    }
    // Mevcut ürünü bul
    const existingIndex = products.findIndex(p => p.barcode === barcode);
    if (existingIndex === -1) {
        if (!silent) alert('Güncellenecek ürün bulunamadı.');
        return { ok: false };
    }
    const existing = products[existingIndex];
    const updatedData = { ...existing, ...updates };

    try {
        // Eğer sunucudan gelen gerçek bir id varsa PATCH dene
        if (existing.id && !String(existing.id).startsWith('local-')) {
            const response = await fetch(getApiUrl('tables/Products/' + existing.id), {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(updates)
            });
            if (response.ok) {
                let updated = null;
                try { updated = await response.json(); } catch (e) { updated = null; }
                const finalRecord = updated || updatedData;
                products[existingIndex] = finalRecord;
                // yerel yedeği de güncelle
                const localList = getLocalList('products');
                const idxLocal = localList.findIndex(p => p.barcode === barcode);
                if (idxLocal !== -1) {
                    localList[idxLocal] = { ...localList[idxLocal], ...updates };
                } else {
                    localList.push(finalRecord);
                }
                setLocalList('products', localList);
                if (!silent) alert('Ürün güncellendi.');
                updateDashboard();
                return { ok: true, record: finalRecord, stored: 'remote' };
            }
        }

        // Sunucuya kaydedilemediyse yerelde güncelle
        products[existingIndex] = updatedData;
        const localList = getLocalList('products');
        const idxLocal = localList.findIndex(p => p.barcode === barcode);
        if (idxLocal !== -1) {
            localList[idxLocal] = { ...localList[idxLocal], ...updates };
        } else {
            localList.push(updatedData);
        }
        setLocalList('products', localList);
        if (!silent) alert('Ürün güncellendi (yerel).');
        updateDashboard();
        return { ok: true, record: updatedData, stored: 'local' };
    } catch (error) {
        console.error('Ürün güncelleme hatası:', error);
        // Hata durumunda da en azından yerelde güncelle
        products[existingIndex] = updatedData;
        const localList = getLocalList('products');
        const idxLocal = localList.findIndex(p => p.barcode === barcode);
        if (idxLocal !== -1) {
            localList[idxLocal] = { ...localList[idxLocal], ...updates };
        } else {
            localList.push(updatedData);
        }
        setLocalList('products', localList);
        if (!silent) alert('Ürün güncellendi (yerel).');
        updateDashboard();
        return { ok: true, record: updatedData, stored: 'local' };
    }
}

// Ürün sil (birden fazla barkod)
async function deleteProductsByBarcodes(barcodes, options = {}) {
    const silent = !!options.silent;
    if (!Array.isArray(barcodes) || barcodes.length === 0) {
        if (!silent) alert('Silinecek ürün bulunamadı.');
        return { ok: false };
    }

    let successCount = 0;
    let errorCount = 0;

    for (const barcode of barcodes) {
        const idx = products.findIndex(p => p.barcode === barcode);
        if (idx === -1) {
            errorCount++;
            continue;
        }
        const product = products[idx];
        try {
            if (product.id && !String(product.id).startsWith('local-')) {
                const response = await fetch(getApiUrl('tables/Products/' + product.id), { method: 'DELETE' });
                if (!response.ok) {
                    throw new Error('Sunucu silme hatası');
                }
            }
            // Başarılıysa listelerden çıkar
            products.splice(idx, 1);
            const localList = getLocalList('products').filter(p => p.barcode !== barcode);
            setLocalList('products', localList);
            successCount++;
        } catch (e) {
            console.error('Ürün silme hatası:', e);
            // Yine de yerelden sil
            products.splice(idx, 1);
            const localList = getLocalList('products').filter(p => p.barcode !== barcode);
            setLocalList('products', localList);
            successCount++;
        }
    }

    if (!silent) {
        alert('Silinen ürün sayısı: ' + successCount + (errorCount ? (' | Hata: ' + errorCount) : ''));
    }
    updateDashboard();
    return { ok: true, deleted: successCount, failed: errorCount };
}

// Yeni depo ekle
async function addNewWarehouse(warehouseData, options = {}) {
    const silent = !!options.silent;
    try {
        const response = await fetch(getApiUrl('tables/Warehouses'), {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(warehouseData)
        });

        if (response.ok) {
            const newWarehouse = await response.json();
            warehouses = mergeByKey([...warehouses, newWarehouse], [], (w) => w?.name);
            setLocalList('warehouses', mergeByKey([...getLocalList('warehouses'), newWarehouse], [], (w) => w?.name));
            if (!silent) alert('Depo başarıyla eklendi.');
            updateDashboard();
            return { ok: true, record: newWarehouse, stored: 'remote' };
        } else {
            const localRecord = { ...warehouseData, id: warehouseData.id || ('local-' + Date.now()) };
            warehouses = mergeByKey([...warehouses, localRecord], [], (w) => w?.name);
            setLocalList('warehouses', mergeByKey([...getLocalList('warehouses'), localRecord], [], (w) => w?.name));
            if (!silent) alert('Depo eklendi (yerel kayıt).');
            updateDashboard();
            return { ok: true, record: localRecord, stored: 'local' };
        }
    } catch (error) {
        console.error('Depo ekleme hatası:', error);
        const localRecord = { ...warehouseData, id: warehouseData.id || ('local-' + Date.now()) };
        warehouses = mergeByKey([...warehouses, localRecord], [], (w) => w?.name);
        setLocalList('warehouses', mergeByKey([...getLocalList('warehouses'), localRecord], [], (w) => w?.name));
        if (!silent) alert('Depo eklendi (yerel kayıt).');
        updateDashboard();
        return { ok: true, record: localRecord, stored: 'local' };
    }
}

// Depo güncelle (ada göre; ad değişirse hareketlerdeki referanslar da güncellenir)
async function updateWarehouseByName(oldName, updates, options = {}) {
    const silent = !!options.silent;
    if (!oldName || !updates || typeof updates !== 'object') {
        if (!silent) alert('Geçersiz güncelleme.');
        return { ok: false };
    }
    const idx = warehouses.findIndex(w => (w.name || '') === oldName);
    if (idx === -1) {
        if (!silent) alert('Güncellenecek depo bulunamadı.');
        return { ok: false };
    }
    const existing = warehouses[idx];
    const newName = (updates.name !== undefined && updates.name !== null) ? String(updates.name).trim() : existing.name;
    const updatedData = { ...existing, ...updates, name: newName || existing.name };

    try {
        if (existing.id && !String(existing.id).startsWith('local-')) {
            const response = await fetch(getApiUrl('tables/Warehouses/' + existing.id), {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: updatedData.name, location: updatedData.location, manager: updatedData.manager })
            });
            if (response.ok) {
                let updated = null;
                try { updated = await response.json(); } catch (e) { updated = null; }
                const finalRecord = updated || updatedData;
                warehouses[idx] = finalRecord;
                const localList = getLocalList('warehouses').map(w => (w.name === oldName) ? finalRecord : w);
                setLocalList('warehouses', localList);
            } else {
                throw new Error('Sunucu güncellemesi başarısız');
            }
        } else {
            warehouses[idx] = updatedData;
            const localList = getLocalList('warehouses').map(w => (w.name === oldName) ? updatedData : w);
            setLocalList('warehouses', localList);
        }
        if (newName !== oldName) {
            stockMovements.forEach(m => {
                if (m.source_warehouse === oldName) m.source_warehouse = newName;
                if (m.target_warehouse === oldName) m.target_warehouse = newName;
            });
            const localMovements = getLocalList('stockMovements');
            localMovements.forEach(m => {
                if (m.source_warehouse === oldName) m.source_warehouse = newName;
                if (m.target_warehouse === oldName) m.target_warehouse = newName;
            });
            setLocalList('stockMovements', localMovements);
        }
        if (!silent) alert('Depo güncellendi.');
        updateDashboard();
        return { ok: true, record: updatedData };
    } catch (e) {
        console.error('Depo güncelleme hatası:', e);
        warehouses[idx] = updatedData;
        const localList = getLocalList('warehouses').map(w => (w.name === oldName) ? updatedData : w);
        setLocalList('warehouses', localList);
        if (newName !== oldName) {
            stockMovements.forEach(m => {
                if (m.source_warehouse === oldName) m.source_warehouse = newName;
                if (m.target_warehouse === oldName) m.target_warehouse = newName;
            });
            const localMovements = getLocalList('stockMovements');
            localMovements.forEach(m => {
                if (m.source_warehouse === oldName) m.source_warehouse = newName;
                if (m.target_warehouse === oldName) m.target_warehouse = newName;
            });
            setLocalList('stockMovements', localMovements);
        }
        if (!silent) alert('Depo güncellendi (yerel).');
        updateDashboard();
        return { ok: true, record: updatedData };
    }
}

// Depo sil (ada göre)
async function deleteWarehouseByName(name, options = {}) {
    const silent = !!options.silent;
    if (!name) {
        if (!silent) alert('Silinecek depo adı belirtilmedi.');
        return { ok: false };
    }
    const idx = warehouses.findIndex(w => (w.name || '') === name);
    if (idx === -1) {
        if (!silent) alert('Depo bulunamadı.');
        return { ok: false };
    }
    const wh = warehouses[idx];
    try {
        if (wh.id && !String(wh.id).startsWith('local-')) {
            const response = await fetch(getApiUrl('tables/Warehouses/' + wh.id), { method: 'DELETE' });
            if (!response.ok) throw new Error('Sunucu silme hatası');
        }
    } catch (e) {
        console.error('Depo silme hatası:', e);
    }
    warehouses.splice(idx, 1);
    const localList = getLocalList('warehouses').filter(w => (w.name || '') !== name);
    setLocalList('warehouses', localList);
    if (!silent) alert('Depo silindi.');
    updateDashboard();
    return { ok: true };
}

// Yeni müşteri ekle
async function addNewCustomer(customerData, options = {}) {
    const silent = !!options.silent;
    try {
        const response = await fetch(getApiUrl('tables/Customers'), {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(customerData)
        });

        if (response.ok) {
            const newCustomer = await response.json();
            customers = mergeByKey([...customers, newCustomer], [], (c) => c?.name);
            setLocalList('customers', mergeByKey([...getLocalList('customers'), newCustomer], [], (c) => c?.name));
            if (!silent) alert('Müşteri başarıyla eklendi.');
            return { ok: true, record: newCustomer, stored: 'remote' };
        } else {
            const localRecord = { ...customerData, id: customerData.id || ('local-' + Date.now()) };
            customers = mergeByKey([...customers, localRecord], [], (c) => c?.name);
            setLocalList('customers', mergeByKey([...getLocalList('customers'), localRecord], [], (c) => c?.name));
            if (!silent) alert('Müşteri eklendi (yerel kayıt).');
            return { ok: true, record: localRecord, stored: 'local' };
        }
    } catch (error) {
        console.error('Müşteri ekleme hatası:', error);
        const localRecord = { ...customerData, id: customerData.id || ('local-' + Date.now()) };
        customers = mergeByKey([...customers, localRecord], [], (c) => c?.name);
        setLocalList('customers', mergeByKey([...getLocalList('customers'), localRecord], [], (c) => c?.name));
        if (!silent) alert('Müşteri eklendi (yerel kayıt).');
        return { ok: true, record: localRecord, stored: 'local' };
    }
}

// CSV ile toplu içe aktarma (ürün/depo/müşteri)
// Yeni sekmede açılan liste sayfaları window.opener üzerinden bunu çağırır.
async function importFromCsv(entityType, csvText, importWarehouseName) {
    const { headers, rows } = parseCsv(csvText);
    if (!rows || rows.length === 0) {
        return { ok: false, message: 'CSV içinde veri bulunamadı.', imported: 0, failed: 0 };
    }

    // Başlık eşleşmelerini bir kez hesaplayalım (performans için)
    const normalizedHeaders = {};
    headers.forEach(h => {
        normalizedHeaders[normalizeHeaderKey(h)] = h;
    });

    const pick = (obj, keys) => {
        for (const k of keys) {
            const nk = normalizeHeaderKey(k);
            const originalHeader = normalizedHeaders[nk];
            if (originalHeader && obj[originalHeader] != null && String(obj[originalHeader]).trim() !== '') {
                return String(obj[originalHeader]).trim();
            }
        }
        return '';
    };

    let imported = 0;
    let failed = 0;
    const errors = [];

    for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        try {
            if (entityType === 'product') {
                const barcode = pick(r, ['barcode', 'barkod', 'urun_barkod', 'urunbarkod']);
                const name = pick(r, ['name', 'urun_adi', 'urunadi', 'urun', 'product_name']);
                const category = pick(r, ['category', 'kategori']);
                const unit = pick(r, ['unit', 'birim']);
                const critical = pick(r, ['critical_stock', 'kritik_stok', 'kritikstok', 'kritik']);
                const currentStockStr = pick(r, ['guncel_stok', 'güncel_stok', 'mevcut_stok', 'stok']);
                const eticaretStockStr = pick(r, ['eticaret_stok', 'e_ticaret_stok', 'e-ticaret_stok', 'eticaret', 'ecommerce_stock', 'eticaret_depo_stok', 'eticaret_depo', 'online_stok']);
                const merkezStockStr = pick(r, ['merkez_stok', 'merkez_depo_stok', 'merkez_depo', 'merkez', 'merkez_stock', 'ana_depo_stok']);
                const rowWarehouseName = pick(r, ['depo_adi', 'depo', 'warehouse_name']);

                if (!barcode || !name) {
                    throw new Error('Zorunlu alan eksik: barkod ve ürün adı');
                }

                const productData = {
                    barcode,
                    name,
                    category: category || 'Diğer',
                    unit: unit || 'Adet',
                    critical_stock: parseInt(critical, 10) || 10
                };

                // Önce ürün var mı kontrol et
                const barcodeStr = String(barcode);
                const existingProduct = products.find(p => String(p.barcode) === barcodeStr);
                let res;
                if (existingProduct) {
                    // Varsa güncelle
                    res = await updateProductByBarcode(barcode, productData, { silent: true });
                } else {
                    // Yoksa ekle
                    res = await addNewProduct(productData, { silent: true });
                }

                if (res?.ok) {
                    imported++;
                    
                    // E-Ticaret ve Merkez depolarını bul
                    let ecommerceWarehouse = warehouses.find(w => getWarehouseType(w.name) === 'e-ticaret');
                    let merkezWarehouse = warehouses.find(w => getWarehouseType(w.name) === 'merkez');

                    // Depolar yoksa bir kez daha garanti etmeyi dene
                    if (!ecommerceWarehouse || !merkezWarehouse) {
                        await ensureDefaultWarehouses();
                        ecommerceWarehouse = warehouses.find(w => getWarehouseType(w.name) === 'e-ticaret');
                        merkezWarehouse = warehouses.find(w => getWarehouseType(w.name) === 'merkez');
                    }

                    // E-Ticaret stok güncelleme
                    if (eticaretStockStr !== '' && ecommerceWarehouse) {
                        const eticaretStock = parseInt(eticaretStockStr, 10);
                        if (!isNaN(eticaretStock)) {
                            const adjRes = await adjustStockByBarcode(barcode, eticaretStock, {
                                silent: true,
                                targetWarehouse: ecommerceWarehouse.name
                            });
                            if (!adjRes || !adjRes.ok) {
                                console.warn('E-Ticaret stok ayarlanamadı (ürün listeye henüz girmemiş olabilir):', barcode, eticaretStock);
                            }
                        }
                    }

                    // Merkez stok güncelleme
                    if (merkezStockStr !== '' && merkezWarehouse) {
                        const merkezStock = parseInt(merkezStockStr, 10);
                        if (!isNaN(merkezStock)) {
                            const adjRes = await adjustStockByBarcode(barcode, merkezStock, {
                                silent: true,
                                targetWarehouse: merkezWarehouse.name
                            });
                            if (!adjRes || !adjRes.ok) {
                                console.warn('Merkez stok ayarlanamadı:', barcode, merkezStock);
                            }
                        }
                    }

                    // Geleneksel guncel_stok (fallback veya ek depo için)
                    const currentStock = parseInt(currentStockStr, 10);
                    const finalWarehouse = rowWarehouseName || importWarehouseName;
                    if (!isNaN(currentStock) && finalWarehouse) {
                        // Eğer bu depo e-ticaret veya merkez değilse veya o sütunlar boşsa işle
                        const isSpecialDepot = (ecommerceWarehouse && finalWarehouse === ecommerceWarehouse.name) || 
                                              (merkezWarehouse && finalWarehouse === merkezWarehouse.name);
                        
                        if (!isSpecialDepot || (isSpecialDepot && eticaretStockStr === '' && merkezStockStr === '')) {
                             await adjustStockByBarcode(barcode, currentStock, {
                                silent: true,
                                targetWarehouse: finalWarehouse
                            });
                        }
                    }
                } else {
                    failed++;
                }
            } else if (entityType === 'warehouse') {
                const name = pick(r, ['name', 'depo_adi', 'depo', 'warehouse_name']);
                const location = pick(r, ['location', 'lokasyon', 'konum']);
                const manager = pick(r, ['manager', 'sorumlu', 'yetkili']);

                if (!name) {
                    throw new Error('Zorunlu alan eksik: depo adı');
                }

                const warehouseData = {
                    name,
                    location: location || 'Belirtilmedi',
                    manager: manager || 'Belirtilmedi'
                };

                const res = await addNewWarehouse(warehouseData, { silent: true });
                if (res?.ok) imported++; else failed++;
            } else if (entityType === 'customer') {
                const name = pick(r, ['name', 'musteri_adi', 'musteri', 'customer_name']);
                const contact = pick(r, ['contact', 'iletisim', 'telefon', 'email']);
                const address = pick(r, ['address', 'adres']);

                if (!name) {
                    throw new Error('Zorunlu alan eksik: müşteri adı');
                }

                const customerData = {
                    name,
                    contact: contact || 'Belirtilmedi',
                    address: address || 'Belirtilmedi'
                };

                const res = await addNewCustomer(customerData, { silent: true });
                if (res?.ok) imported++; else failed++;
            } else {
                return { ok: false, message: 'Bilinmeyen entityType.', imported: 0, failed: 0 };
            }
        } catch (e) {
            failed++;
            errors.push({ row: i + 2, error: e?.message || String(e) }); // +2 çünkü header var
        }
    }

    // yönetim ekranındaki sayaçlar/dashboard güncel kalsın
    updateDashboard();

    return {
        ok: imported > 0 && failed === 0,
        imported,
        failed,
        errors
    };
}

// Listeleri göster
function showProductList() {
    if (!currentUser) {
        alert('Lütfen giriş yapın.');
        return;
    }
    const modalEl = document.getElementById('productListModal');
    if (!modalEl) {
        alert('Ürün listesi bileşeni bulunamadı.');
        return;
    }
    renderProductListModal();
    const modal = new bootstrap.Modal(modalEl);
    modal.show();
}

// Ürün listesi modalını doldur
function renderProductListModal() {
    const tbody = document.getElementById('productListTableBody');
    if (!tbody) return;

    const isAdmin = currentUser && currentUser.role === 'admin';
    const thSelect = document.getElementById('productListThSelect');
    const thActions = document.getElementById('productListThActions');
    const btnNew = document.getElementById('btnProductNew');
    const btnDelete = document.getElementById('btnProductDeleteSelected');

    if (isAdmin) {
        thSelect?.classList.remove('d-none');
        thActions?.classList.remove('d-none');
        btnNew?.classList.remove('d-none');
        btnDelete?.classList.remove('d-none');
    } else {
        thSelect?.classList.add('d-none');
        thActions?.classList.add('d-none');
        btnNew?.classList.add('d-none');
        btnDelete?.classList.add('d-none');
    }

    // Depo seçeneklerini doldur (toplu stoklar için depo) - her zaman doldur, ürün kontrolünden önce
    const warehouseSelect = document.getElementById('productImportWarehouse');
    if (warehouseSelect) {
        warehouseSelect.innerHTML = '<option value="">Depo Seçin (zorunlu)</option>';
        warehouses.forEach(function(w) {
            const opt = document.createElement('option');
            opt.value = w.name;
            opt.textContent = w.name;
            warehouseSelect.appendChild(opt);
        });
    }

    if (!products.length) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">Henüz ürün bulunmuyor</td></tr>';
        return;
    }

    const searchInput = document.getElementById('productListSearch');
    const term = searchInput ? normalizeTextForSearch(searchInput.value.trim()) : '';

    const filtered = term
        ? products.filter(p => {
            const name = normalizeTextForSearch(p.name || '');
            const barcode = String(p.barcode || '');
            return name.includes(term) || barcode.includes(term);
        })
        : products;

    if (!filtered.length) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">Aramaya uygun ürün bulunamadı</td></tr>';
        return;
    }

    tbody.innerHTML = filtered.map(p => {
        const stock = calculateCurrentStock(p.barcode);
        const selectTd = isAdmin
            ? `<td><input type="checkbox" class="product-row-select" data-barcode="${p.barcode}"></td>`
            : '';
        const stockTd = isAdmin
            ? `<td>
                    <button type="button" class="btn btn-outline-secondary btn-sm w-100 text-start" onclick="openProductEditModal('${p.barcode}', 'stock')" title="Stok Adedini Düzelt">
                        <span class="fw-semibold me-1">${stock}</span>
                        <span class="text-muted small">Düzelt</span>
                    </button>
               </td>`
            : `<td>${stock}</td>`;
        const actionsTd = isAdmin
            ? `<td>
                    <div class="btn-group btn-group-sm">
                        <button class="btn btn-outline-primary" onclick="editProductFromModal('${p.barcode}')" title="Düzenle">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button class="btn btn-outline-danger" onclick="deleteProductFromModal('${p.barcode}')" title="Sil">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
               </td>`
            : '';

        return `
            <tr>
                ${selectTd}
                <td>${p.name || ''}</td>
                <td>${p.barcode || ''}</td>
                <td>${p.category || ''}</td>
                <td>${p.unit || ''}</td>
                ${stockTd}
                ${actionsTd}
            </tr>
        `;
    }).join('');

    const chkAll = document.getElementById('productListChkAll');
    if (chkAll) {
        chkAll.onchange = function() {
            const checked = this.checked;
            document.querySelectorAll('.product-row-select').forEach(chk => {
                chk.checked = checked;
            });
        };
    }
}

function openProductEditModal(barcode, focusField) {
    const titleEl = document.getElementById('productEditModalTitle');
    const origInput = document.getElementById('productEditOriginalBarcode');
    const barcodeInput = document.getElementById('productEditBarcode');
    const nameInput = document.getElementById('productEditName');
    const categoryInput = document.getElementById('productEditCategory');
    const unitInput = document.getElementById('productEditUnit');
    const piecesPerBoxInput = document.getElementById('productEditPiecesPerBox');
    const criticalInput = document.getElementById('productEditCritical');
    const initialQtyWrap = document.getElementById('productEditInitialQtyWrap');
    const initialQtyInput = document.getElementById('productEditInitialQty');
    const initialQtyHelp = document.getElementById('productEditInitialQtyHelp');
    const stockWrap = document.getElementById('productEditStockWrap');
    const stockInputEcommerce = document.getElementById('productEditStockEcommerce');
    const stockInputMerkez = document.getElementById('productEditStockMerkez');
    const stockCurrentEcommerce = document.getElementById('productEditStockEcommerceCurrent');
    const stockCurrentMerkez = document.getElementById('productEditStockMerkezCurrent');
    const barcodeHelp = document.getElementById('productEditBarcodeHelp');

    if (barcode) {
        const p = products.find(x => x.barcode === barcode);
        if (!p) {
            alert('Ürün bulunamadı.');
            return;
        }
        if (titleEl) titleEl.innerHTML = '<i class="fas fa-edit me-2"></i>Ürün Düzenle';
        if (origInput) origInput.value = barcode;
        const canChangeBarcode = currentUser && currentUser.role === 'admin';
        if (barcodeInput) {
            barcodeInput.value = p.barcode || '';
            barcodeInput.readOnly = !canChangeBarcode;
        }
        if (barcodeHelp) {
            barcodeHelp.textContent = canChangeBarcode
                ? 'Yönetici olarak barkodu düzenleyebilirsiniz.'
                : 'Yeni ürün için barkod girin; düzenlemede sadece yönetici değiştirebilir.';
        }
        if (nameInput) nameInput.value = p.name || '';
        if (categoryInput) categoryInput.value = p.category || '';
        if (unitInput) unitInput.value = p.unit || 'Adet';
        if (piecesPerBoxInput) piecesPerBoxInput.value = p.pieces_per_box || 1;
        if (criticalInput) criticalInput.value = String(p.critical_stock ?? 10);
        if (initialQtyWrap) initialQtyWrap.classList.add('d-none');
        if (stockWrap) stockWrap.classList.remove('d-none');
        
        // E-Ticaret ve Merkez deposu stoklarını hesapla ve göster
        const ecommerceStock = calculateStockByType(barcode, 'e-ticaret');
        const merkezStock = calculateStockByType(barcode, 'merkez');
        
        if (stockInputEcommerce) {
            stockInputEcommerce.value = '';
            stockInputEcommerce.placeholder = 'Mevcut stok: ' + ecommerceStock;
        }
        if (stockCurrentEcommerce) {
            stockCurrentEcommerce.textContent = ecommerceStock;
        }
        
        if (stockInputMerkez) {
            stockInputMerkez.value = '';
            stockInputMerkez.placeholder = 'Mevcut stok: ' + merkezStock;
        }
        if (stockCurrentMerkez) {
            stockCurrentMerkez.textContent = merkezStock;
        }
    } else {
        if (titleEl) titleEl.innerHTML = '<i class="fas fa-plus me-2"></i>Yeni Ürün Ekle';
        if (origInput) origInput.value = '';
        if (barcodeInput) {
            barcodeInput.value = '';
            barcodeInput.readOnly = false;
        }
        if (nameInput) nameInput.value = '';
        if (categoryInput) categoryInput.value = 'Diğer';
        if (unitInput) unitInput.value = 'Adet';
        if (piecesPerBoxInput) piecesPerBoxInput.value = '1';
        if (criticalInput) criticalInput.value = '10';
        if (barcodeHelp) {
            barcodeHelp.textContent = 'Yeni ürün için barkod girin; düzenlemede sadece yönetici değiştirebilir.';
        }
        if (initialQtyWrap) initialQtyWrap.classList.remove('d-none');
        if (initialQtyInput) initialQtyInput.value = '0';
        if (initialQtyHelp) {
            const defaultWh = pickDefaultInitialStockWarehouseName();
            initialQtyHelp.textContent = 'Bu adet için stok girişi varsayılan depo: ' + defaultWh;
        }
        if (stockWrap) stockWrap.classList.add('d-none');
        if (stockInputEcommerce) stockInputEcommerce.value = '';
        if (stockInputMerkez) stockInputMerkez.value = '';
    }

    const modalEl = document.getElementById('productEditModal');
    if (modalEl) {
        const modal = new bootstrap.Modal(modalEl);
        modal.show();
        // Stok düzeltmeden geldiyse stok alanına odaklan
        if (focusField === 'stock' && stockInputEcommerce && !stockWrap?.classList.contains('d-none')) {
            setTimeout(function() {
                stockInputEcommerce.focus();
                stockInputEcommerce.select && stockInputEcommerce.select();
            }, 200);
        }
    }
}

function editProductFromModal(barcode) {
    openProductEditModal(barcode);
}

function pickDefaultInitialStockWarehouseName() {
    try {
        const merkez = (warehouses || []).find(function(w) { return getWarehouseType(w?.name) === 'merkez'; });
        if (merkez && merkez.name) return merkez.name;
        if (warehouses && warehouses.length && warehouses[0] && warehouses[0].name) return warehouses[0].name;
    } catch (e) {}
    return 'Stok Düzeltme';
}

async function addQuickStockInMovement(barcode, qty, targetWarehouseName) {
    if (!barcode || !qty || qty <= 0) return { ok: false };
    const movement = {
        movement_type: 'Stok Girişi',
        product_barcode: barcode,
        quantity: qty,
        source_warehouse: 'Dış Kaynak',
        target_warehouse: targetWarehouseName || pickDefaultInitialStockWarehouseName(),
        movement_date: new Date().toISOString(),
        created_by: (currentUser && (currentUser.id || currentUser.username)) || 'unknown',
        notes: 'Yeni ürün başlangıç stoku'
    };

    const saveLocally = function(data) {
        const localRecord = { ...data, id: 'local-' + Date.now() };
        stockMovements.push(localRecord);
        const localMovements = getLocalList('stockMovements');
        localMovements.push(localRecord);
        setLocalList('stockMovements', localMovements);
        return localRecord;
    };

    try {
        const response = await fetch(getApiUrl('tables/StockMovements'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(movement)
        });
        if (response.ok) {
            const rec = await response.json();
            stockMovements.push(rec);
            updateDashboard();
            return { ok: true, record: rec, stored: 'remote' };
        }
        saveLocally(movement);
        updateDashboard();
        return { ok: true, record: movement, stored: 'local' };
    } catch (e) {
        console.error('Başlangıç stok kaydı hatası:', e);
        saveLocally(movement);
        updateDashboard();
        return { ok: true, record: movement, stored: 'local' };
    }
}

function saveProductEdit() {
    const origInput = document.getElementById('productEditOriginalBarcode');
    const barcodeInput = document.getElementById('productEditBarcode');
    const nameInput = document.getElementById('productEditName');
    const categoryInput = document.getElementById('productEditCategory');
    const unitInput = document.getElementById('productEditUnit');
    const piecesPerBoxInput = document.getElementById('productEditPiecesPerBox');
    const criticalInput = document.getElementById('productEditCritical');
    const stockInputEcommerce = document.getElementById('productEditStockEcommerce');
    const stockInputMerkez = document.getElementById('productEditStockMerkez');

    const originalBarcode = origInput ? origInput.value.trim() : '';
    const barcode = barcodeInput ? barcodeInput.value.trim() : '';
    const name = nameInput ? nameInput.value.trim() : '';
    const category = categoryInput ? categoryInput.value.trim() : '';
    const unit = unitInput ? unitInput.value.trim() : '';
    let piecesPerBox = parseInt(piecesPerBoxInput ? piecesPerBoxInput.value : '1', 10);
    if (isNaN(piecesPerBox) || piecesPerBox < 1) piecesPerBox = 1;
    let critical = parseInt(criticalInput ? criticalInput.value : '10', 10);
    if (isNaN(critical) || critical < 0) critical = 10;

    if (!name) {
        alert('Ürün adı zorunludur.');
        return;
    }

    if (originalBarcode) {
        const canChangeBarcode = currentUser && currentUser.role === 'admin';
        
        // E-Ticaret ve Merkez deposu için stok değerlerini al
        const ecommerceStockVal = stockInputEcommerce && stockInputEcommerce.value.trim() !== '' ? parseInt(stockInputEcommerce.value.trim(), 10) : null;
        const merkezStockVal = stockInputMerkez && stockInputMerkez.value.trim() !== '' ? parseInt(stockInputMerkez.value.trim(), 10) : null;
        
        const updates = {
            name: name,
            category: category || 'Diğer',
            unit: unit || 'Adet',
            pieces_per_box: piecesPerBox,
            critical_stock: critical
        };
        let finalBarcode = originalBarcode;
        if (canChangeBarcode && barcode && barcode !== originalBarcode) {
            const existingOther = products.find(function(p) { return p.barcode === barcode && p.barcode !== originalBarcode; });
            if (existingOther) {
                alert('Bu barkoda sahip başka bir ürün zaten mevcut: ' + (existingOther.name || ''));
                return;
            }
            updates.barcode = barcode;
            finalBarcode = barcode;
        }

        updateProductByBarcode(originalBarcode, updates).then(async function() {
            // Depoları çalışma anında tekrar bul ve yoksa oluşturmayı dene
            let ecommerceWarehouse = warehouses.find(function(w) { return getWarehouseType(w?.name) === 'e-ticaret'; });
            let merkezWarehouse = warehouses.find(function(w) { return getWarehouseType(w?.name) === 'merkez'; });
            
            if (!ecommerceWarehouse && ecommerceStockVal !== null && !isNaN(ecommerceStockVal) && ecommerceStockVal >= 0) {
                try {
                    await ensureDefaultWarehouses();
                } catch (e) {
                    console.error('E-ticaret deposu oluşturulamadı:', e);
                }
                ecommerceWarehouse = warehouses.find(function(w) { return getWarehouseType(w?.name) === 'e-ticaret'; });
            }
            if (!merkezWarehouse && merkezStockVal !== null && !isNaN(merkezStockVal) && merkezStockVal >= 0) {
                try {
                    await ensureDefaultWarehouses();
                } catch (e) {
                    console.error('Merkez deposu oluşturulamadı:', e);
                }
                merkezWarehouse = warehouses.find(function(w) { return getWarehouseType(w?.name) === 'merkez'; });
            }
            // E-Ticaret deposu için stok düzeltmesi
            if (ecommerceStockVal !== null && !isNaN(ecommerceStockVal) && ecommerceStockVal >= 0 && ecommerceWarehouse) {
                await adjustStockByBarcode(finalBarcode, ecommerceStockVal, {
                    silent: true,
                    targetWarehouse: ecommerceWarehouse.name
                });
            }
            
            // Merkez deposu için stok düzeltmesi
            if (merkezStockVal !== null && !isNaN(merkezStockVal) && merkezStockVal >= 0 && merkezWarehouse) {
                await adjustStockByBarcode(finalBarcode, merkezStockVal, {
                    silent: true,
                    targetWarehouse: merkezWarehouse.name
                });
            }
            
            // En az bir stok düzeltmesi yapıldıysa bilgi mesajı göster
            if ((ecommerceStockVal !== null && !isNaN(ecommerceStockVal) && ecommerceStockVal >= 0 && ecommerceWarehouse) ||
                (merkezStockVal !== null && !isNaN(merkezStockVal) && merkezStockVal >= 0 && merkezWarehouse)) {
                alert('Ürün bilgileri ve stoklar başarıyla güncellendi.');
            }
        }).then(function() {
            if (finalBarcode !== originalBarcode) {
                // Eski barkodlu stok hareketlerini de yeni barkoda taşı
                const oldCode = originalBarcode;
                const newCode = finalBarcode;
                stockMovements.forEach(function(m) {
                    if (m.product_barcode === oldCode) {
                        m.product_barcode = newCode;
                    }
                });
                const localMovements = getLocalList('stockMovements');
                localMovements.forEach(function(m) {
                    if (m.product_barcode === oldCode) {
                        m.product_barcode = newCode;
                    }
                });
                setLocalList('stockMovements', localMovements);
                // Sunucu tarafını en iyi çabayla güncelle
                stockMovements.forEach(function(m) {
                    if (m.product_barcode === newCode && m.id && !String(m.id).startsWith('local-')) {
                        fetch(getApiUrl('tables/StockMovements/' + m.id), {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ product_barcode: newCode })
                        }).catch(function(e) {
                            console.error('Stok hareketi barkod güncelleme hatası:', e);
                        });
                    }
                });
            }
            const modalEl = document.getElementById('productEditModal');
            if (modalEl) {
                const m = bootstrap.Modal.getInstance(modalEl);
                if (m) m.hide();
            }
            renderProductListModal();
        });
    } else {
        if (!barcode) {
            alert('Barkod zorunludur.');
            return;
        }
        const existing = products.find(function(p) { return p.barcode === barcode; });
        if (existing) {
            alert('Bu barkoda sahip bir ürün zaten mevcut: ' + (existing.name || ''));
            return;
        }
        addNewProduct({
            barcode: barcode,
            name: name,
            category: category || 'Diğer',
            unit: unit || 'Adet',
            pieces_per_box: piecesPerBox,
            critical_stock: critical
        }, { silent: false }).then(function() {
            const qtyInput = document.getElementById('productEditInitialQty');
            let initialQty = 0;
            if (qtyInput && qtyInput.value !== '') {
                initialQty = parseInt(qtyInput.value, 10);
                if (isNaN(initialQty) || initialQty < 0) initialQty = 0;
            }
            if (initialQty > 0) {
                const targetWh = pickDefaultInitialStockWarehouseName();
                return addQuickStockInMovement(barcode, initialQty, targetWh);
            }
            return null;
        }).then(function() {
            const modalEl = document.getElementById('productEditModal');
            if (modalEl) {
                const m = bootstrap.Modal.getInstance(modalEl);
                if (m) m.hide();
            }
            renderProductListModal();
        });
    }
}

function deleteProductFromModal(barcode) {
    if (!confirm('Bu ürünü silmek istediğinize emin misiniz?')) return;
    deleteProductsByBarcodes([barcode]).then(() => {
        renderProductListModal();
    });
}

function deleteSelectedProductsFromModal() {
    const selected = Array.from(document.querySelectorAll('.product-row-select'))
        .filter(chk => chk.checked)
        .map(chk => chk.getAttribute('data-barcode'));
    if (!selected.length) {
        alert('Lütfen silmek için en az bir ürün seçin.');
        return;
    }
    if (!confirm('Seçili ' + selected.length + ' ürünü silmek istediğinize emin misiniz?')) return;
    deleteProductsByBarcodes(selected).then(() => {
        const chkAll = document.getElementById('productListChkAll');
        if (chkAll) chkAll.checked = false;
        renderProductListModal();
    });
}

function quickNewProductFromModal() {
    openProductEditModal(null);
}

function showWarehouseList() {
    if (!currentUser) {
        alert('Lütfen giriş yapın.');
        return;
    }
    const modalEl = document.getElementById('warehouseListModal');
    if (!modalEl) {
        alert('Depo listesi bileşeni bulunamadı.');
        return;
    }
    renderWarehouseListModal();
    const modal = new bootstrap.Modal(modalEl);
    modal.show();
}

function editWarehouseFromModal(warehouseName) {
    const w = warehouses.find(x => (x.name || '') === warehouseName);
    if (!w) {
        alert('Depo bulunamadı.');
        return;
    }
    const origInput = document.getElementById('warehouseEditOriginalName');
    const nameInput = document.getElementById('warehouseEditName');
    const locationInput = document.getElementById('warehouseEditLocation');
    const managerSelect = document.getElementById('warehouseEditManager');
    if (origInput) origInput.value = warehouseName;
    if (nameInput) nameInput.value = w.name || '';
    if (locationInput) locationInput.value = w.location || '';
    if (managerSelect) {
        managerSelect.innerHTML = '<option value="">— Sorumlu seçin —</option>';
        const managerStr = (w.manager || '').trim().toLowerCase();
        const currentManagers = managerStr.split(',').map(m => m.trim().toLowerCase());
        
        (users || []).forEach(function(u) {
            const un = (u.username || '').trim();
            const fn = (u.full_name || '').trim();
            const opt = document.createElement('option');
            opt.value = un;
            opt.textContent = fn ? fn + (un ? ' (' + un + ')' : '') : un || '—';
            managerSelect.appendChild(opt);
            
            // Eğer kullanıcı adı veya tam adı sorumlu listesinde varsa seçili yap
            if (currentManagers.some(m => m === un.toLowerCase() || m === fn.toLowerCase())) {
                opt.selected = true;
            }
        });
    }
    const editModal = document.getElementById('warehouseEditModal');
    if (editModal) {
        const modal = new bootstrap.Modal(editModal);
        modal.show();
    }
}

function saveWarehouseEdit() {
    const origInput = document.getElementById('warehouseEditOriginalName');
    const nameInput = document.getElementById('warehouseEditName');
    const locationInput = document.getElementById('warehouseEditLocation');
    const managerInput = document.getElementById('warehouseEditManager');
    const originalName = origInput ? origInput.value.trim() : '';
    const name = nameInput ? nameInput.value.trim() : '';
    if (!originalName) {
        alert('Düzenlenecek depo bilgisi bulunamadı.');
        return;
    }
    if (!name) {
        alert('Depo adı zorunludur.');
        return;
    }
    const location = locationInput ? locationInput.value.trim() : '';
    const managerSelect = document.getElementById('warehouseEditManager');
    let manager = '';
    if (managerSelect && managerSelect.selectedOptions) {
        manager = Array.from(managerSelect.selectedOptions)
            .map(opt => opt.value)
            .filter(v => v !== '')
            .join(', ');
    }
    updateWarehouseByName(originalName, {
        name: name,
        location: location || 'Belirtilmedi',
        manager: manager || 'Belirtilmedi'
    }).then(() => {
        const editModal = document.getElementById('warehouseEditModal');
        if (editModal) {
            const m = bootstrap.Modal.getInstance(editModal);
            if (m) m.hide();
        }
        renderWarehouseListModal();
    });
}

function deleteWarehouseFromModal(warehouseName) {
    if (!confirm('Bu depoyu silmek istediğinize emin misiniz? Stok hareketleri depo adıyla kalacaktır.')) return;
    deleteWarehouseByName(warehouseName).then(() => renderWarehouseListModal());
}

function renderWarehouseListModal() {
    const tbody = document.getElementById('warehouseListTableBody');
    if (!tbody) return;

    const showActions = hasPermission('management');
    const colCount = 4;

    if (!warehouses.length) {
        tbody.innerHTML = '<tr><td colspan="' + colCount + '" class="text-center text-muted">Henüz depo bulunmuyor</td></tr>';
        return;
    }

    const searchInput = document.getElementById('warehouseListSearch');
    const term = searchInput ? normalizeTextForSearch(searchInput.value.trim()) : '';

    const filtered = term
        ? warehouses.filter(w => {
            const name = normalizeTextForSearch(w.name || '');
            const loc = normalizeTextForSearch(w.location || '');
            return name.includes(term) || loc.includes(term);
        })
        : warehouses;

    if (!filtered.length) {
        tbody.innerHTML = '<tr><td colspan="' + colCount + '" class="text-center text-muted">Aramaya uygun depo bulunamadı</td></tr>';
        return;
    }

    tbody.innerHTML = filtered.map(w => {
        const actionsHtml = showActions
            ? `<td class="text-nowrap">
                <button type="button" class="btn btn-sm btn-outline-primary me-1" onclick="editWarehouseFromModal('${(w.name || '').replace(/'/g, "\\'")}')" title="Düzenle">
                    <i class="fas fa-edit"></i>
                </button>
                <button type="button" class="btn btn-sm btn-outline-danger" onclick="deleteWarehouseFromModal('${(w.name || '').replace(/'/g, "\\'")}')" title="Sil">
                    <i class="fas fa-trash"></i>
                </button>
               </td>`
            : '<td></td>';
        const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        const managerStr = (w.manager || '').trim().toLowerCase();
        const managerUser = (users || []).find(function(u) {
            return (u.username || '').trim().toLowerCase() === managerStr || (u.full_name || '').trim().toLowerCase() === managerStr;
        });
        const managerDisplay = managerUser ? (managerUser.full_name || managerUser.username || w.manager) : w.manager;
        return `<tr>
            <td>${esc(w.name)}</td>
            <td>${esc(w.location)}</td>
            <td>${esc(managerDisplay)}</td>
            ${actionsHtml}
        </tr>`;
    }).join('');
}

function showCustomerList() {
    if (!currentUser) {
        alert('Lütfen giriş yapın.');
        return;
    }
    const modalEl = document.getElementById('customerListModal');
    if (!modalEl) {
        alert('Müşteri listesi bileşeni bulunamadı.');
        return;
    }
    renderCustomerListModal();
    const modal = new bootstrap.Modal(modalEl);
    modal.show();
}

function renderCustomerListModal() {
    const tbody = document.getElementById('customerListTableBody');
    if (!tbody) return;

    const canManage = currentUser && (currentUser.role === 'admin' || currentUser.role === 'manager');
    const thSelect = document.getElementById('customerListThSelect');
    const thActions = document.getElementById('customerListThActions');
    const btnNew = document.getElementById('btnCustomerNew');
    const btnDelete = document.getElementById('btnCustomerDeleteSelected');

    if (canManage) {
        thSelect?.classList.remove('d-none');
        thActions?.classList.remove('d-none');
        btnNew?.classList.remove('d-none');
        btnDelete?.classList.remove('d-none');
    } else {
        thSelect?.classList.add('d-none');
        thActions?.classList.add('d-none');
        btnNew?.classList.add('d-none');
        btnDelete?.classList.add('d-none');
    }

    const colCount = canManage ? 5 : 3;

    if (!customers.length) {
        tbody.innerHTML = '<tr><td colspan="' + colCount + '" class="text-center text-muted">Henüz müşteri bulunmuyor</td></tr>';
        return;
    }

    const searchInput = document.getElementById('customerListSearch');
    const term = searchInput ? normalizeTextForSearch(searchInput.value.trim()) : '';

    const filtered = term
        ? customers.filter(c => {
            const name = normalizeTextForSearch(c.name || '');
            const contact = normalizeTextForSearch(c.contact || '');
            return name.includes(term) || contact.includes(term);
        })
        : customers;

    if (!filtered.length) {
        tbody.innerHTML = '<tr><td colspan="' + colCount + '" class="text-center text-muted">Aramaya uygun müşteri bulunamadı</td></tr>';
        return;
    }

    const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    tbody.innerHTML = filtered.map(c => {
        const selectTd = canManage
            ? `<td class="text-center align-middle" style="width:40px;"><input type="checkbox" class="customer-row-select" data-name="${esc(c.name || '')}"></td>`
            : '';
        const actionsTd = canManage
            ? `<td class="text-center align-middle" style="width:120px;">
                    <div class="btn-group btn-group-sm">
                        <button class="btn btn-outline-primary" onclick="editCustomerFromModal('${String(c.name || '').replace(/'/g, "\\'")}')" title="Düzenle">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button class="btn btn-outline-danger" onclick="deleteCustomerFromModal('${String(c.name || '').replace(/'/g, "\\'")}')" title="Sil">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
               </td>`
            : '';

        return `
            <tr>
                ${selectTd}
                <td>${esc(c.name)}</td>
                <td>${esc(c.contact)}</td>
                <td>${esc(c.address)}</td>
                ${actionsTd}
            </tr>
        `;
    }).join('');

    const chkAll = document.getElementById('customerListChkAll');
    if (chkAll) {
        chkAll.onchange = function() {
            const checked = this.checked;
            document.querySelectorAll('.customer-row-select').forEach(chk => {
                chk.checked = checked;
            });
        };
    }
}

function openCustomerEditModal(customerName) {
    const titleEl = document.getElementById('customerEditModalTitle');
    const origInput = document.getElementById('customerEditOriginalName');
    const nameInput = document.getElementById('customerEditName');
    const contactInput = document.getElementById('customerEditContact');
    const addressInput = document.getElementById('customerEditAddress');

    if (customerName) {
        const c = customers.find(x => (x.name || '') === customerName);
        if (!c) {
            alert('Müşteri bulunamadı.');
            return;
        }
        if (titleEl) titleEl.innerHTML = '<i class="fas fa-edit me-2"></i>Müşteri Düzenle';
        if (origInput) origInput.value = customerName;
        if (nameInput) nameInput.value = c.name || '';
        if (contactInput) contactInput.value = c.contact || '';
        if (addressInput) addressInput.value = c.address || '';
    } else {
        if (titleEl) titleEl.innerHTML = '<i class="fas fa-plus me-2"></i>Yeni Müşteri Ekle';
        if (origInput) origInput.value = '';
        if (nameInput) nameInput.value = '';
        if (contactInput) contactInput.value = '';
        if (addressInput) addressInput.value = '';
    }

    const modalEl = document.getElementById('customerEditModal');
    if (modalEl) {
        const modal = new bootstrap.Modal(modalEl);
        modal.show();
    }
}

function editCustomerFromModal(customerName) {
    openCustomerEditModal(customerName);
}

async function updateCustomerByName(oldName, updates, options = {}) {
    const silent = !!options.silent;
    if (!oldName || !updates || typeof updates !== 'object') {
        if (!silent) alert('Geçersiz güncelleme.');
        return { ok: false };
    }
    const idx = customers.findIndex(c => (c.name || '') === oldName);
    if (idx === -1) {
        if (!silent) alert('Güncellenecek müşteri bulunamadı.');
        return { ok: false };
    }
    const existing = customers[idx];
    const newName = (updates.name !== undefined && updates.name !== null) ? String(updates.name).trim() : existing.name;
    const updatedData = { ...existing, ...updates, name: newName || existing.name };

    try {
        if (existing.id && !String(existing.id).startsWith('local-')) {
            const response = await fetch(getApiUrl('tables/Customers/' + existing.id), {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: updatedData.name, contact: updatedData.contact, address: updatedData.address })
            });
            if (response.ok) {
                let updated = null;
                try { updated = await response.json(); } catch (e) { updated = null; }
                const finalRecord = updated || updatedData;
                customers[idx] = finalRecord;
                const localList = getLocalList('customers').map(c => (c.name === oldName) ? finalRecord : c);
                setLocalList('customers', localList);
            } else {
                throw new Error('Sunucu güncellemesi başarısız');
            }
        } else {
            customers[idx] = updatedData;
            const localList = getLocalList('customers').map(c => (c.name === oldName) ? updatedData : c);
            setLocalList('customers', localList);
        }

        if (newName !== oldName) {
            stockMovements.forEach(m => {
                if ((m.movement_type === 'Müşteri Çıkışı' || m.movement_type === 'Çıkış') && m.target_warehouse === oldName) {
                    m.target_warehouse = newName;
                }
            });
            const localMovements = getLocalList('stockMovements');
            localMovements.forEach(m => {
                if ((m.movement_type === 'Müşteri Çıkışı' || m.movement_type === 'Çıkış') && m.target_warehouse === oldName) {
                    m.target_warehouse = newName;
                }
            });
            setLocalList('stockMovements', localMovements);
        }

        if (!silent) alert('Müşteri güncellendi.');
        updateDashboard();
        return { ok: true, record: updatedData };
    } catch (e) {
        console.error('Müşteri güncelleme hatası:', e);
        customers[idx] = updatedData;
        const localList = getLocalList('customers').map(c => (c.name === oldName) ? updatedData : c);
        setLocalList('customers', localList);
        if (!silent) alert('Müşteri güncellendi (yerel).');
        updateDashboard();
        return { ok: true, record: updatedData };
    }
}

async function deleteCustomersByNames(names, options = {}) {
    const silent = !!options.silent;
    if (!Array.isArray(names) || names.length === 0) {
        if (!silent) alert('Silinecek müşteri bulunamadı.');
        return { ok: false };
    }

    let successCount = 0;
    let errorCount = 0;

    for (const name of names) {
        const idx = customers.findIndex(c => (c.name || '') === name);
        if (idx === -1) {
            errorCount++;
            continue;
        }
        const c = customers[idx];
        try {
            if (c.id && !String(c.id).startsWith('local-')) {
                const response = await fetch(getApiUrl('tables/Customers/' + c.id), { method: 'DELETE' });
                if (!response.ok) throw new Error('Sunucu silme hatası');
            }
            customers.splice(idx, 1);
            const localList = getLocalList('customers').filter(x => (x.name || '') !== name);
            setLocalList('customers', localList);
            successCount++;
        } catch (e) {
            console.error('Müşteri silme hatası:', e);
            customers.splice(idx, 1);
            const localList = getLocalList('customers').filter(x => (x.name || '') !== name);
            setLocalList('customers', localList);
            successCount++;
        }
    }

    if (!silent) {
        alert('Silinen müşteri sayısı: ' + successCount + (errorCount ? (' | Hata: ' + errorCount) : ''));
    }
    updateDashboard();
    return { ok: true, deleted: successCount, failed: errorCount };
}

function saveCustomerEdit() {
    const origInput = document.getElementById('customerEditOriginalName');
    const nameInput = document.getElementById('customerEditName');
    const contactInput = document.getElementById('customerEditContact');
    const addressInput = document.getElementById('customerEditAddress');

    const originalName = origInput ? origInput.value.trim() : '';
    const name = nameInput ? nameInput.value.trim() : '';
    const contact = contactInput ? contactInput.value.trim() : '';
    const address = addressInput ? addressInput.value.trim() : '';

    if (!name) {
        alert('Müşteri adı zorunludur.');
        return;
    }

    if (originalName) {
        updateCustomerByName(originalName, {
            name: name,
            contact: contact || 'Belirtilmedi',
            address: address || 'Belirtilmedi'
        }).then(function() {
            const modalEl = document.getElementById('customerEditModal');
            if (modalEl) {
                const m = bootstrap.Modal.getInstance(modalEl);
                if (m) m.hide();
            }
            renderCustomerListModal();
        });
    } else {
        const exists = customers.some(c => (c.name || '').trim().toLowerCase() === name.toLowerCase());
        if (exists) {
            alert('Bu isimde bir müşteri zaten mevcut.');
            return;
        }
        addNewCustomer({
            name: name,
            contact: contact || 'Belirtilmedi',
            address: address || 'Belirtilmedi'
        }, { silent: false }).then(function() {
            const modalEl = document.getElementById('customerEditModal');
            if (modalEl) {
                const m = bootstrap.Modal.getInstance(modalEl);
                if (m) m.hide();
            }
            renderCustomerListModal();
        });
    }
}

function deleteCustomerFromModal(customerName) {
    if (!confirm('Bu müşteriyi silmek istediğinize emin misiniz? Stok hareketleri müşteri adıyla kalacaktır.')) return;
    deleteCustomersByNames([customerName]).then(() => renderCustomerListModal());
}

function deleteSelectedCustomersFromModal() {
    const selected = Array.from(document.querySelectorAll('.customer-row-select'))
        .filter(chk => chk.checked)
        .map(chk => chk.getAttribute('data-name'));
    if (!selected.length) {
        alert('Lütfen silmek için en az bir müşteri seçin.');
        return;
    }
    if (!confirm('Seçili ' + selected.length + ' müşteriyi silmek istediğinize emin misiniz?')) return;
    deleteCustomersByNames(selected).then(() => {
        const chkAll = document.getElementById('customerListChkAll');
        if (chkAll) chkAll.checked = false;
        renderCustomerListModal();
    });
}

// Ürün CSV import (modal içinden)
async function importProductsFromCsvInModal() {
    const fileInput = document.getElementById('productCsvInput');
    const resultBox = document.getElementById('productCsvResult');
    if (!fileInput || !fileInput.files || !fileInput.files[0]) {
        alert('Lütfen bir CSV dosyası seçin.');
        return;
    }
    const file = fileInput.files[0];
    const warehouseSelect = document.getElementById('productImportWarehouse');
    const importWarehouse = warehouseSelect ? warehouseSelect.value.trim() : '';
    const text = await readFileWithTurkishEncoding(file);
    resultBox.classList.remove('d-none');
    resultBox.className = 'alert alert-info mb-3';
    resultBox.textContent = 'İçe aktarılıyor...';
    const res = await importFromCsv('product', text, importWarehouse || undefined);
    if (res && (res.imported || res.failed)) {
        let msg = 'İçe aktarılan: ' + res.imported + ' | Hatalı: ' + res.failed;
        if (res.errors && res.errors.length > 0) {
            msg += ' (İlk hata: ' + res.errors[0].error + ')';
        }
        resultBox.className = 'alert ' + (res.failed ? 'alert-warning' : 'alert-success') + ' mb-3';
        resultBox.textContent = msg;
    } else {
        resultBox.className = 'alert alert-danger mb-3';
        resultBox.textContent = (res && res.message) ? res.message : 'İçe aktarma başarısız.';
    }
    renderProductListModal();
}

// Müşteri CSV import (modal içinden)
async function importCustomersFromCsvInModal() {
    const fileInput = document.getElementById('customerCsvInput');
    const resultBox = document.getElementById('customerCsvResult');
    if (!fileInput || !fileInput.files || !fileInput.files[0]) {
        alert('Lütfen bir CSV dosyası seçin.');
        return;
    }
    const file = fileInput.files[0];
    const text = await readFileWithTurkishEncoding(file);
    resultBox.classList.remove('d-none');
    resultBox.className = 'alert alert-info mb-3';
    resultBox.textContent = 'İçe aktarılıyor...';
    const res = await importFromCsv('customer', text);
    if (res && (res.imported || res.failed)) {
        const msg = 'İçe aktarılan: ' + res.imported + ' | Hatalı: ' + res.failed;
        resultBox.className = 'alert ' + (res.failed ? 'alert-warning' : 'alert-success') + ' mb-3';
        resultBox.textContent = msg;
    } else {
        resultBox.className = 'alert alert-danger mb-3';
        resultBox.textContent = (res && res.message) ? res.message : 'İçe aktarma başarısız.';
    }
    renderCustomerListModal();
}

// Ürün CSV şablonu indir
function downloadProductCsvTemplate() {
    // Excel (TR) için sütun ayırıcı olarak ; kullanalım, her başlık ayrı sütun olur
    // Başlıklar: barkod | urun_adi | kategori | birim | kritik_stok | eticaret_stok | merkez_stok
    const content = 'barkod;urun_adi;kategori;birim;kritik_stok;eticaret_stok;merkez_stok\n' +
                    '8690000000001;Ornek_Urun;Gida;Adet;10;5;0\n';
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'urun_sablon.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

// Müşteri CSV şablonu indir
function downloadCustomerCsvTemplate() {
    // Başlıklar ayrı sütun: musteri_adi | iletisim | adres
    const content = 'musteri_adi;iletisim;adres\n' +
                    'Ornek_Musteri;0555 000 00 00;Istanbul\n';
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'musteri_sablon.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

// Dosyayı Türkçe karakter desteğiyle oku (UTF-8 değilse Windows-1254 dene)
async function readFileWithTurkishEncoding(file) {
    if (!file) return '';
    const buffer = await file.arrayBuffer();
    // Önce UTF-8 dene
    let text = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
    // Eğer çok sayıda replacement karakter (�) varsa Windows-1254 ile tekrar dene
    const badCount = (text.match(/\uFFFD/g) || []).length;
    if (badCount > 0) {
        try {
            text = new TextDecoder('windows-1254', { fatal: false }).decode(buffer);
        } catch (e) {
            // Tarayıcı desteklemiyorsa UTF-8 versiyonunu kullanmaya devam et
            console.error('windows-1254 decode desteklenmiyor, UTF-8 kullanılacak:', e);
        }
    }
    return text;
}

// Kamera ile barkod tarama - her seferinde arka kamera (environment) zorunlu
var barcodeCodeReader = null;
var barcodeScanningActive = false;
var barcodeStream = null;

async function openBarcodeCamera() {
    var video = document.getElementById('barcodeVideo');
    var statusDiv = document.getElementById('barcodeStatus');
    if (!video || !statusDiv) return;

    try {
        if (typeof ZXing === 'undefined') {
            alert('Barkod tarama kütüphanesi yüklenemedi. Lütfen sayfayı yenileyin.');
            return;
        }

        closeBarcodeCamera();

        var modal = new bootstrap.Modal(document.getElementById('barcodeCameraModal'));
        modal.show();

        statusDiv.innerHTML = '<p class="text-info"><i class="fas fa-spinner fa-spin me-2"></i>Arka kamera açılıyor...</p>';

        // Önce sadece arka kamerayı (environment) iste - böylece her seferinde aynı kamera açılır
        var constraints = {
            video: {
                facingMode: 'environment',
                width: { ideal: 1280 },
                height: { ideal: 720 }
            },
            audio: false
        };

        barcodeStream = await navigator.mediaDevices.getUserMedia(constraints);
        video.srcObject = barcodeStream;
        video.setAttribute('playsinline', 'true');
        video.setAttribute('webkit-playsinline', 'true');
        video.muted = true;

        await new Promise(function(resolve, reject) {
            video.onloadedmetadata = function() {
                video.play().then(resolve).catch(reject);
            };
            video.onerror = reject;
        });

        statusDiv.innerHTML = '<p class="text-success"><i class="fas fa-check-circle me-2"></i>Kamera hazır. Barkodu kameraya gösterin.</p>';

        barcodeCodeReader = new ZXing.BrowserMultiFormatReader();
        barcodeScanningActive = true;

        barcodeCodeReader.decodeFromVideoElement(video, function(result, err) {
            if (result && barcodeScanningActive) {
                var barcode = result.getText().trim();
                if (barcode) {
                    barcodeScanningActive = false;
                    try { barcodeCodeReader.reset(); } catch (e) {}
                    closeBarcodeCamera();
                    clearQuickBarcodeResult();
                    var input = document.getElementById('quickBarcode');
                    if (input) input.value = barcode;
                    setTimeout(function() { scanBarcode(); }, 300);
                }
            }
            if (err && typeof ZXing !== 'undefined' && !(err instanceof ZXing.NotFoundException)) {
                console.warn('Barkod okuma:', err);
            }
        });

    } catch (error) {
        console.error('Kamera açma hatası:', error);
        if (barcodeStream) {
            barcodeStream.getTracks().forEach(function(t) { t.stop(); });
            barcodeStream = null;
        }
        if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
            statusDiv.innerHTML = '<p class="text-danger"><i class="fas fa-exclamation-triangle me-2"></i>Kamera izni verilmedi. Lütfen tarayıcıda kamera iznini açın ve sayfayı yenileyin.</p>';
        } else if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
            statusDiv.innerHTML = '<p class="text-danger"><i class="fas fa-exclamation-triangle me-2"></i>Kamera bulunamadı.</p>';
        } else if (error.name === 'OverconstrainedError') {
            statusDiv.innerHTML = '<p class="text-danger"><i class="fas fa-exclamation-triangle me-2"></i>Arka kamera kullanılamıyor. Cihazınızda arka kamera olup olmadığını kontrol edin.</p>';
        } else {
            statusDiv.innerHTML = '<p class="text-danger"><i class="fas fa-exclamation-triangle me-2"></i>Kamera açılamadı: ' + (error.message || error) + '</p>';
        }
    }
}

function closeBarcodeCamera() {
    barcodeScanningActive = false;

    if (barcodeCodeReader) {
        try {
            barcodeCodeReader.reset();
        } catch (e) {
            console.warn('CodeReader reset hatası:', e);
        }
        barcodeCodeReader = null;
    }

    if (barcodeStream) {
        barcodeStream.getTracks().forEach(function(track) {
            track.stop();
        });
        barcodeStream = null;
    }

    var video = document.getElementById('barcodeVideo');
    if (video) {
        video.srcObject = null;
    }

    var modal = bootstrap.Modal.getInstance(document.getElementById('barcodeCameraModal'));
    if (modal) {
        modal.hide();
    }

    var statusDiv = document.getElementById('barcodeStatus');
    if (statusDiv) {
        statusDiv.innerHTML = '<p class="text-muted">Kamerayı barkoda doğrultun...</p>';
    }
}

document.addEventListener('DOMContentLoaded', function() {
    const barcodeCameraModal = document.getElementById('barcodeCameraModal');
    if (barcodeCameraModal) {
        barcodeCameraModal.addEventListener('hidden.bs.modal', function() {
            closeBarcodeCamera();
        });
    }
});

// Şifre Sıfırlama Fonksiyonları
var passwordResetData = {
    email: '',
    otp: '',
    otpTimer: null,
    otpExpiry: null
};

// Şifre sıfırlama modalını göster
function showPasswordResetModal() {
    var modal = new bootstrap.Modal(document.getElementById('passwordResetModal'));
    document.getElementById('resetEmail').value = '';
    document.getElementById('resetEmailResult').className = 'alert d-none';
    modal.show();
}

// Şifre sıfırlama e-postası gönder
async function sendPasswordReset() {
    console.log('Şifre sıfırlama fonksiyonu çağrıldı');
    
    var email = document.getElementById('resetEmail').value.trim();
    var resultDiv = document.getElementById('resetEmailResult');
    
    console.log('Girilen e-posta:', email);
    
    if (!email) {
        showResult(resultDiv, 'Lütfen e-posta adresinizi girin.', 'danger');
        return;
    }
    
    if (!validateEmail(email)) {
        showResult(resultDiv, 'Geçerli bir e-posta adresi girin.', 'danger');
        return;
    }
    
    // Butonu disable et
    var sendBtn = document.querySelector('[onclick="sendPasswordReset()"]');
    if (sendBtn) {
        sendBtn.disabled = true;
        sendBtn.innerHTML = '<i class="fas fa-spinner fa-spin me-1"></i>Gönderiliyor...';
    }
    
    try {
        // Kullanıcıyı bul (hem API hem de yerel veritabanında)
        var user = null;
        
        try {
            // API'den dene
            var response = await fetch(getApiUrl('tables/Users'));
            if (response.ok) {
                var result = await response.json();
                if (result && result.data && Array.isArray(result.data)) {
                    user = result.data.find(function(u) { return u.email === email && u.status === 'active'; });
                }
            }
        } catch (e) {
            console.warn('API kullanılamadı, yerel veriler denenecek:', e);
        }
        
        // Yerel veritabanında ara
        if (!user) {
            var localUsers = getLocalList('users');
            user = localUsers.find(function(u) { return u.email === email && (u.status === 'active' || !u.status); });
        }
        
        if (!user) {
            showResult(resultDiv, 'Bu e-posta adresi ile kayıtlı aktif kullanıcı bulunamadı.', 'warning');
            return;
        }
        
        console.log('Kullanıcı bulundu:', user);
        
        // OTP oluştur
        var otp = generateOTP();
        var expiry = new Date(Date.now() + 5 * 60 * 1000); // 5 dakika
        
        console.log('OTP oluşturuldu:', otp);
        
        // OTP'yi localStorage'a kaydet (gerçek uygulamada sunucuda saklanır)
        passwordResetData = {
            email: email,
            otp: otp,
            userId: user.id || user.username,
            otpExpiry: expiry.toISOString()
        };
        
        localStorage.setItem('passwordResetData', JSON.stringify(passwordResetData));
        
        // E-posta gönder
        var emailSent = await sendOTPEmail(email, otp, user.fullName || user.username);
        
        if (emailSent) {
            showResult(resultDiv, 'Doğrulama kodu e-posta adresinize gönderildi.', 'success');
            
            // 2 saniye sonra OTP modalını göster
            setTimeout(function() {
                bootstrap.Modal.getInstance(document.getElementById('passwordResetModal')).hide();
                showOTPVerificationModal();
            }, 2000);
        } else {
            showResult(resultDiv, 'E-posta gönderilirken bir hata oluştu. Lütfen tekrar deneyin.', 'danger');
        }
    } catch (error) {
        console.error('Şifre sıfırlama hatası:', error);
        showResult(resultDiv, 'Bir hata oluştu: ' + error.message, 'danger');
    } finally {
        // Butonu enable et
        if (sendBtn) {
            sendBtn.disabled = false;
            sendBtn.innerHTML = '<i class="fas fa-paper-plane me-1"></i>Şifre Gönder';
        }
    }
}

// OTP doğrulama modalını göster
function showOTPVerificationModal() {
    var modal = new bootstrap.Modal(document.getElementById('otpVerificationModal'));
    document.getElementById('otpCode').value = '';
    document.getElementById('otpResult').className = 'alert d-none';
    document.getElementById('resendOTPBtn').disabled = true;
    
    // Timer'ı başlat
    startOTPTimer();
    
    modal.show();
}

// OTP timer'ını başlat
function startOTPTimer() {
    var duration = 300; // 5 dakika
    var timerElement = document.getElementById('otpTimer');
    
    if (passwordResetData.otpTimer) {
        clearInterval(passwordResetData.otpTimer);
    }
    
    passwordResetData.otpTimer = setInterval(function() {
        var minutes = Math.floor(duration / 60);
        var seconds = duration % 60;
        timerElement.textContent = minutes.toString().padStart(2, '0') + ':' + seconds.toString().padStart(2, '0');
        
        if (duration <= 0) {
            clearInterval(passwordResetData.otpTimer);
            timerElement.textContent = 'Süre Doldu';
            document.getElementById('resendOTPBtn').disabled = false;
        }
        
        duration--;
    }, 1000);
}

// OTP doğrula
function verifyOTP() {
    var enteredOTP = document.getElementById('otpCode').value.trim();
    var resultDiv = document.getElementById('otpResult');
    
    if (!enteredOTP || enteredOTP.length !== 6) {
        showResult(resultDiv, 'Lütfen 6 haneli doğrulama kodunu girin.', 'danger');
        return;
    }
    
    var resetData = JSON.parse(localStorage.getItem('passwordResetData') || '{}');
    
    if (!resetData.otp || !resetData.otpExpiry) {
        showResult(resultDiv, 'Doğrulama kodu bulunamadı. İşlemi yeniden başlatın.', 'danger');
        return;
    }
    
    if (new Date() > new Date(resetData.otpExpiry)) {
        showResult(resultDiv, 'Doğrulama kodunun süresi dolmuş. Yeni kod isteyin.', 'danger');
        document.getElementById('resendOTPBtn').disabled = false;
        return;
    }
    
    if (enteredOTP === resetData.otp) {
        showResult(resultDiv, 'Doğrulama başarılı! Yeni şifre belirleyebilirsiniz.', 'success');
        
        // Timer'ı durdur
        if (passwordResetData.otpTimer) {
            clearInterval(passwordResetData.otpTimer);
        }
        
        // 2 saniya sonra yeni şifre modalını göster
        setTimeout(function() {
            bootstrap.Modal.getInstance(document.getElementById('otpVerificationModal')).hide();
            showNewPasswordModal();
        }, 2000);
    } else {
        showResult(resultDiv, 'Doğrulama kodu hatalı. Lütfen kontrol edin.', 'danger');
    }
}

// Yeni şifre modalını göster
function showNewPasswordModal() {
    var modal = new bootstrap.Modal(document.getElementById('newPasswordModal'));
    document.getElementById('newPassword').value = '';
    document.getElementById('confirmPassword').value = '';
    document.getElementById('newPasswordResult').className = 'alert d-none';
    updatePasswordStrength('');
    
    modal.show();
}

// Yeni şifre belirle
async function setNewPassword() {
    var newPassword = document.getElementById('newPassword').value;
    var confirmPassword = document.getElementById('confirmPassword').value;
    var resultDiv = document.getElementById('newPasswordResult');
    
    if (!newPassword || newPassword.length < 6) {
        showResult(resultDiv, 'Şifre en az 6 karakter olmalıdır.', 'danger');
        return;
    }
    
    if (newPassword !== confirmPassword) {
        showResult(resultDiv, 'Şifreler eşleşmiyor. Lütfen kontrol edin.', 'danger');
        return;
    }
    
    var resetData = JSON.parse(localStorage.getItem('passwordResetData') || '{}');
    
    if (!resetData.userId) {
        showResult(resultDiv, 'Şifre sıfırlama verisi bulunamadı. İşlemi yeniden başlatın.', 'danger');
        return;
    }
    
    try {
        // Şifreyi güncelle (API'de)
        var updated = false;
        
        try {
            var response = await fetch(getApiUrl('tables/Users/' + resetData.userId), {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ password: newPassword })
            });
            
            if (response.ok) {
                updated = true;
            }
        } catch (e) {
            console.warn('API güncelleme başarısız, yerel veriler deneniyor:', e);
        }
        
        // Yerel veritabanını güncelle
        if (!updated) {
            var localUsers = getLocalList('users');
            var userIndex = localUsers.findIndex(function(u) { 
                return (u.id === resetData.userId || u.username === resetData.userId); 
            });
            
            if (userIndex !== -1) {
                localUsers[userIndex].password = newPassword;
                localStorage.setItem('users', JSON.stringify(localUsers));
                updated = true;
            }
        }
        
        if (updated) {
            showResult(resultDiv, 'Şifreniz başarıyla güncellendi! Giriş yapabilirsiniz.', 'success');
            
            // Temizle
            localStorage.removeItem('passwordResetData');
            if (passwordResetData.otpTimer) {
                clearInterval(passwordResetData.otpTimer);
            }
            
            // 3 saniye sonra modalı kapat
            setTimeout(function() {
                bootstrap.Modal.getInstance(document.getElementById('newPasswordModal')).hide();
            }, 3000);
        } else {
            showResult(resultDiv, 'Şifre güncellenirken bir hata oluştu. Lütfen tekrar deneyin.', 'danger');
        }
    } catch (error) {
        console.error('Şifre güncelleme hatası:', error);
        showResult(resultDiv, 'Bir hata oluştu. Lütfen daha sonra tekrar deneyin.', 'danger');
    }
}

// OTP'yi yeniden gönder
function resendOTP() {
    var resetData = JSON.parse(localStorage.getItem('passwordResetData') || '{}');
    
    if (resetData.email) {
        document.getElementById('resetEmail').value = resetData.email;
        sendPasswordReset();
    }
}

// Şifre gücünü kontrol et
function updatePasswordStrength(password) {
    var strength = 0;
    var strengthBar = document.getElementById('passwordStrengthBar');
    var strengthText = document.getElementById('passwordStrengthText');
    
    if (password.length >= 6) strength++;
    if (password.length >= 10) strength++;
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) strength++;
    if (/[0-9]/.test(password)) strength++;
    if (/[^a-zA-Z0-9]/.test(password)) strength++;
    
    var strengthLevels = [
        { width: '0%', color: 'bg-danger', text: 'Çok Zayıf' },
        { width: '20%', color: 'bg-danger', text: 'Zayıf' },
        { width: '40%', color: 'bg-warning', text: 'Orta' },
        { width: '60%', color: 'bg-info', text: 'İyi' },
        { width: '80%', color: 'bg-success', text: 'Güçlü' },
        { width: '100%', color: 'bg-success', text: 'Çok Güçlü' }
    ];
    
    var level = strengthLevels[strength];
    strengthBar.style.width = level.width;
    strengthBar.className = 'progress-bar ' + level.color;
    strengthText.textContent = 'Şifre gücü: ' + level.text;
}

// Şifre visibility toggle fonksiyonları
function toggleNewPasswordVisibility() {
    var passwordInput = document.getElementById('newPassword');
    var toggleIcon = document.getElementById('newPasswordToggle');
    
    if (passwordInput.type === 'password') {
        passwordInput.type = 'text';
        toggleIcon.className = 'fas fa-eye-slash';
    } else {
        passwordInput.type = 'password';
        toggleIcon.className = 'fas fa-eye';
    }
}

function toggleConfirmPasswordVisibility() {
    var passwordInput = document.getElementById('confirmPassword');
    var toggleIcon = document.getElementById('confirmPasswordToggle');
    
    if (passwordInput.type === 'password') {
        passwordInput.type = 'text';
        toggleIcon.className = 'fas fa-eye-slash';
    } else {
        passwordInput.type = 'password';
        toggleIcon.className = 'fas fa-eye';
    }
}

// Yardımcı fonksiyonlar
function generateOTP() {
    return Math.floor(100000 + Math.random() * 900000).toString();
}

function validateEmail(email) {
    var re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(email);
}

function showResult(element, message, type) {
    element.className = 'alert alert-' + type;
    element.textContent = message;
    element.classList.remove('d-none');
}

// EmailJS ile e-posta gönderme fonksiyonu
async function sendOTPEmail(email, otp, userName) {
    try {
        console.log('EmailJS gönderimi başlatılıyor...');
        
        // EmailJS'in yüklü olduğunu kontrol et
        if (typeof emailjs === 'undefined') {
            throw new Error('EmailJS kütüphanesi yüklenmedi. Sayfayı yenileyin.');
        }
        
        var templateParams = {
            email: email,
            name: userName,
            otp_code: otp,
            code: otp,
            verification_code: otp,
            passcode: otp,
            reset_link: window.location.href,
            expiry_time: "5 dakika",
            time: "5 dakika",
            date: new Date().toLocaleDateString('tr-TR'),
            tarih: new Date().toLocaleDateString('tr-TR')
        };
        
        console.log('Template parametreleri:', templateParams);
        
        // Email gönder
        var response = await emailjs.send('service_12c44z9', 'template_pez1lyo', templateParams);
        console.log('EmailJS ile e-posta gönderildi:', response);
        
        if (response && response.status === 200) {
            return true;
        } else {
            throw new Error('Email gönderilemedi. Status: ' + (response ? response.status : 'unknown'));
        }
        
    } catch (error) {
        console.error('EmailJS gönderim hatası detayı:', error);
        console.error('Error type:', typeof error);
        console.error('Error message:', error.message);
        console.error('Error stack:', error.stack);
        
        var errorMessage = 'Bilinmeyen hata';
        if (error.message) {
            errorMessage = error.message;
        } else if (typeof error === 'string') {
            errorMessage = error;
        } else if (error.text) {
            errorMessage = error.text;
        }
        
        throw new Error('E-posta gönderilemedi: ' + errorMessage);
    }
}

// Event listener'ları ekle
document.addEventListener('DOMContentLoaded', function() {
    // EmailJS'i başlat
    if (typeof emailjs !== 'undefined') {
        try {
            emailjs.init("C7JCYml_ruCbLmGL8");
            console.log('EmailJS başarıyla başlatıldı');
        } catch (error) {
            console.error('EmailJS başlatılamadı:', error);
        }
    } else {
        console.error('EmailJS kütüphanesi bulunamadı');
    }
    
    // Şifre gücünü anlık güncelle
    var newPasswordInput = document.getElementById('newPassword');
    if (newPasswordInput) {
        newPasswordInput.addEventListener('input', function() {
            updatePasswordStrength(this.value);
        });
    }
    
    // OTP input'unu sadece sayı kabul et
    var otpInput = document.getElementById('otpCode');
    if (otpInput) {
        otpInput.addEventListener('input', function() {
            this.value = this.value.replace(/[^0-9]/g, '');
        });
    }
});
