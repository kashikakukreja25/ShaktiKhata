
import { supabase } from './supabase.js';

// ==========================================
// 1. GLOBAL VARIABLES
// ==========================================

let transactions = [];
let currentUser = null;
let currentBusinessId = null;
let editingTransactionId = null;

const $ = (id) => document.getElementById(id);

const money = (value) =>
    new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0
    }).format(value || 0);


// ==========================================
// 2. DATE HELPERS
// ==========================================

function localDateString(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");

    return `${y}-${m}-${d}`;
}

function formatDate(value) {
    return new Date(`${value}T00:00:00`).toLocaleDateString(
        "en-IN",
        {
            day: "2-digit",
            month: "short",
            year: "2-digit"
        }
    );
}

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, c => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[c]));
}


// ==========================================
// 3. CONNECT USER AND BUSINESS
// ==========================================

async function initializeApp() {
    const { data: { user }, error } =
        await supabase.auth.getUser();

    if (error || !user) {
        window.location.href = "auth.html";
        return;
    }

    currentUser = user;

    const { data: membership, error: memberError } =
        await supabase
            .from("business_members")
            .select("business_id")
            .eq("user_id", user.id)
            .limit(1)
            .maybeSingle();

    if (memberError || !membership) {
        console.error("Business membership error:", memberError);
        alert("Could not find your business workspace.");
        return;
    }

    currentBusinessId = membership.business_id;

    console.log("Business connected:", currentBusinessId);
}


// ==========================================
// 4. LOAD TRANSACTIONS FROM SUPABASE
// ==========================================

async function loadSupabaseTransactions() {
    const { data, error } = await supabase
        .from("transactions")
        .select("*")
        .eq("business_id", currentBusinessId)
        .order("transaction_date", { ascending: false });

    if (error) {
        console.error("Transaction loading error:", error);
        showToast("Could not load transactions.");
        return false;
    }

    transactions = data.map(item => ({
        id: item.id,
        name: item.description || item.category || "Transaction",
        type: item.transaction_type,
        amount: Number(item.amount),
        category: item.category,
        date: item.transaction_date,
        notes: ""
    }));

    renderDashboard();

    return true;
}


// ==========================================
// 5. FILTER TRANSACTIONS
// ==========================================

function getPeriodTransactions() {
    const period = $("periodSelect").value;
    const now = new Date();

    const start = new Date(
        now.getFullYear(),
        now.getMonth(),
        1
    );

    if (period === "week") {
        start.setDate(now.getDate() - 6);
    }

    if (period === "year") {
        start.setMonth(0, 1);
    }

    if (period === "all") {
        return transactions;
    }

    return transactions.filter(t => {
        const date = new Date(`${t.date}T00:00:00`);
        return date >= start && date <= now;
    });
}


// ==========================================
// 6. CALCULATE TOTALS
// ==========================================

function totals(items) {
    return items.reduce((result, t) => {
        result[t.type] += Number(t.amount);

        return result;
    }, {
        sale: 0,
        expense: 0,
        investment: 0
    });
}


// ==========================================
// 7. UPDATE DASHBOARD
// ==========================================

function renderDashboard() {
    const items = getPeriodTransactions();
    const sum = totals(items);

    const profit = sum.sale - sum.expense;

    $("investmentValue").textContent = money(sum.investment);
    $("salesValue").textContent = money(sum.sale);
    $("expensesValue").textContent = money(sum.expense);
    $("profitValue").textContent = money(profit);

    $("chartSales").textContent = money(sum.sale);

    $("breakSales").textContent = money(sum.sale);
    $("breakExpenses").textContent = money(sum.expense);
    $("breakInvestment").textContent = money(sum.investment);

    $("donutProfit").textContent = money(profit);

    $("shareTotal").textContent = money(Math.max(0, profit));

    $("partnerOne").textContent = money(Math.max(0, profit) * 0.5);
    $("partnerTwo").textContent = money(Math.max(0, profit) * 0.3);
    $("partnerThree").textContent = money(Math.max(0, profit) * 0.2);

    const total = sum.sale + sum.expense + sum.investment;

    const salePct = total ? (sum.sale / total) * 100 : 55;
    const expensePct = total ? (sum.expense / total) * 100 : 27;

    $("profitDonut").style.background =
        `conic-gradient(
            #9270c7 0 ${salePct}%,
            #e8a4b8 ${salePct}% ${salePct + expensePct}%,
            #e9e1f3 ${salePct + expensePct}% 100%
        )`;

    renderTransactions(items);
    renderChart(items);
    renderSalesPage();
    renderExpensesPage();
}


// ==========================================
// 8. DISPLAY TRANSACTIONS
// ==========================================


function renderTransactions(items) {
    const sorted = [...items].sort(
        (a, b) => b.date.localeCompare(a.date)
    );

    // Dashboard: show latest 5
    const rows = sorted.slice(0, 5);

    // Transactions page: show all transactions
    const allRows = sorted;

    function createRows(list) {
        return list.map(t => {
            const isExpense = t.type === "expense";
            const isInvestment = t.type === "investment";

            const sign = isExpense ? "−" : "+";

            const typeLabel = isExpense
                ? "Expense"
                : isInvestment ? "Investment" : "Sale";

            const icon = isExpense
                ? "↙"
                : isInvestment ? "₹" : "↗";

            const amountClass = isExpense
                ? "amount-negative"
                : "amount-positive";

            return `
                <tr>
                    <td>
                        <div class="transaction-name">
                            <span class="transaction-icon">${icon}</span>
                            ${escapeHtml(t.name)}
                        </div>
                    </td>

                    <td>${formatDate(t.date)}</td>

                    <td>${escapeHtml(t.category || "Other")}</td>

                    <td>
                        <span class="type-pill ${escapeHtml(t.type)}">
                            ${typeLabel}
                        </span>
                    </td>

                    <td class="${amountClass}">
                        ${sign}${money(t.amount)}
                    </td>

                    <td>
                        <button class="edit-transaction"
                            data-id="${escapeHtml(String(t.id))}">
                            Edit
                        </button>

                        <button class="delete-transaction"
                            data-id="${escapeHtml(String(t.id))}">
                            Delete
                        </button>
                    </td>
                </tr>
            `;
        }).join("");
    }

    $("transactionRows").innerHTML = createRows(rows);

    $("allTransactionRows").innerHTML = createRows(allRows);

    $("emptyState").style.display =
        rows.length ? "none" : "block";

    $("allTransactionsEmpty").style.display =
        allRows.length ? "none" : "block";
}

function renderSalesPage() {

    // Get only sales transactions
    const sales = transactions
        .filter(t => t.type === "sale")
        .sort((a, b) => b.date.localeCompare(a.date));

    // Calculate sales figures
    const totalSales = sales.reduce(
        (sum, t) => sum + Number(t.amount), 0
    );

    const salesCount = sales.length;

    const averageSale = salesCount
        ? totalSales / salesCount
        : 0;

    // Update summary cards
    $("salesPageTotal").textContent = money(totalSales);
    $("salesPageCount").textContent = salesCount;
    $("salesPageAverage").textContent = money(averageSale);

    // Display sales history
    $("salesRows").innerHTML = sales.map(t => `
        <tr>
            <td>
                <div class="transaction-name">
                    <span class="transaction-icon">↗</span>
                    ${escapeHtml(t.name)}
                </div>
            </td>

            <td>${formatDate(t.date)}</td>

            <td>${escapeHtml(t.category || "Other")}</td>

            <td class="amount-positive">
                +${money(t.amount)}
            </td>

            <td>
                <button class="edit-transaction"
                    data-id="${escapeHtml(String(t.id))}">
                    Edit
                </button>

                <button class="delete-transaction"
                    data-id="${escapeHtml(String(t.id))}">
                    Delete
                </button>
            </td>
        </tr>
    `).join("");

    $("salesEmpty").style.display =
        salesCount ? "none" : "block";
}
function renderExpensesPage() {
    const expenses = transactions
        .filter(t => t.type === "expense")
        .sort((a, b) => b.date.localeCompare(a.date));

    const totalExpenses = expenses.reduce(
        (sum, t) => sum + Number(t.amount), 0
    );

    const expensesCount = expenses.length;

    const averageExpense = expensesCount
        ? totalExpenses / expensesCount
        : 0;

    $("expensesPageTotal").textContent = money(totalExpenses);
    $("expensesPageCount").textContent = expensesCount;
    $("expensesPageAverage").textContent = money(averageExpense);

    $("expensesRows").innerHTML = expenses.map(t => `
        <tr>
            <td>
                <div class="transaction-name">
                    <span class="transaction-icon">↘</span>
                    ${escapeHtml(t.name)}
                </div>
            </td>
            <td>${formatDate(t.date)}</td>
            <td>${escapeHtml(t.category || "Other")}</td>
            <td class="amount-negative">-${money(t.amount)}</td>
            <td>
                <button class="edit-transaction" data-id="${escapeHtml(String(t.id))}">Edit</button>
                <button class="delete-transaction" data-id="${escapeHtml(String(t.id))}">Delete</button>
            </td>
        </tr>
    `).join("");

    $("expensesEmpty").style.display =
        expensesCount ? "none" : "block";
}



// ==========================================
// 9. RENDER CHART
// ==========================================

function renderChart(items) {
    const period = $("periodSelect").value;
    const now = new Date();

    let buckets = [];

    if (period === "week") {
        buckets = Array.from({ length: 7 }, (_, i) => {
            const d = new Date();

            d.setDate(now.getDate() - 6 + i);

            return {
                label: d.toLocaleDateString("en-IN", {
                    weekday: "short"
                }),
                key: localDateString(d)
            };
        });

    } else if (period === "year" || period === "all") {
        buckets = Array.from({ length: 12 }, (_, i) => {
            const d = new Date(now.getFullYear(), i, 1);

            return {
                label: d.toLocaleDateString("en-IN", {
                    month: "short"
                }),
                key: `${d.getFullYear()}-${String(i + 1).padStart(2, "0")}`
            };
        });

    } else {
        buckets = Array.from({ length: 4 }, (_, i) => {
            const d = new Date(
                now.getFullYear(),
                now.getMonth(),
                1 + i * 7
            );

            return {
                label: `Week ${i + 1}`,
                key: i
            };
        });
    }

    function getBucketTotal(type, bucket, index) {
        return items
            .filter(t => {
                if (t.type !== type) return false;

                if (period === "week") {
                    return t.date === bucket.key;
                }

                if (period === "year" || period === "all") {
                    return t.date.startsWith(bucket.key);
                }

                const day = Number(t.date.slice(8, 10));

                return Math.min(
                    3,
                    Math.floor((day - 1) / 7)
                ) === index;
            })
            .reduce((sum, t) => sum + Number(t.amount), 0);
    }

    const sales = buckets.map((b, i) =>
        getBucketTotal("sale", b, i)
    );

    const expenses = buckets.map((b, i) =>
        getBucketTotal("expense", b, i)
    );

    const max = Math.max(1000, ...sales, ...expenses) * 1.2;

    const x = i =>
        buckets.length === 1
            ? 340
            : 8 + i * (664 / (buckets.length - 1));

    const y = value => 194 - (value / max) * 174;

    const salesPoints = sales
        .map((v, i) => `${x(i)},${y(v)}`)
        .join(" ");

    const expensePoints = expenses
        .map((v, i) => `${x(i)},${y(v)}`)
        .join(" ");

    $("salesLine").setAttribute("points", salesPoints);

    $("expensesLine").setAttribute("points", expensePoints);

    $("salesArea").setAttribute(
        "d",
        `M ${x(0)},194 L ${sales
            .map((v, i) => `${x(i)},${y(v)}`)
            .join(" L ")} L ${x(sales.length - 1)},194 Z`
    );

    $("chartLabels").innerHTML = buckets
        .map(b => `<span>${b.label}</span>`)
        .join("");

    $("chartDots").innerHTML = sales
        .map((v, i) =>
            `<circle cx="${x(i)}" cy="${y(v)}" r="3.5"
                fill="#9270c7" stroke="white" stroke-width="2"/>`
        )
        .join("");
}


// ==========================================
// 10. TOAST MESSAGE
// ==========================================

function showToast(message) {
    $("toast").textContent = message;

    $("toast").classList.add("show");

    setTimeout(() => {
        $("toast").classList.remove("show");
    }, 2600);
}


// ==========================================
// 11. OPEN AND CLOSE MODAL
// ==========================================

function openModal() {
    editingTransactionId = null;

    $("transactionForm").reset();

    $("modalTitle").textContent = "Add Transaction";

    $("transactionDate").value =
        localDateString(new Date());

    $("modalBackdrop").classList.add("open");

    $("modalBackdrop").setAttribute("aria-hidden", "false");

    $("transactionName").focus();
}

function closeModal() {
    $("modalBackdrop").classList.remove("open");

    $("modalBackdrop").setAttribute("aria-hidden", "true");

    editingTransactionId = null;
}


// ==========================================
// 12. SAVE OR UPDATE TRANSACTION
// ==========================================

$("transactionForm").addEventListener("submit", async event => {
    event.preventDefault();

    const amount = Number($("transactionAmount").value);

    if (!Number.isFinite(amount) || amount <= 0) {
        showToast("Please enter an amount greater than zero.");
        return;
    }

    const transaction = {
        transaction_type: $("transactionType").value,
        amount: amount,
        category: $("transactionCategory").value,
        description: $("transactionName").value.trim(),
        transaction_date: $("transactionDate").value
    };

    const submitButton = $("transactionForm").querySelector(
        '[type="submit"]'
    );

    if (submitButton) submitButton.disabled = true;

    try {
        let query;

        if (editingTransactionId) {
            query = supabase
                .from("transactions")
                .update(transaction)
                .eq("id", editingTransactionId)
                .eq("business_id", currentBusinessId);

        } else {
            transaction.business_id = currentBusinessId;
            transaction.created_by = currentUser.id;

            query = supabase
                .from("transactions")
                .insert([transaction]);
        }

        const { error } = await query;

        if (error) throw error;

        const wasEditing = Boolean(editingTransactionId);

        editingTransactionId = null;

        const loaded = await loadSupabaseTransactions();

        if (!loaded) return;

        closeModal();

        $("transactionForm").reset();

        showToast(
            wasEditing
                ? "Transaction updated successfully!"
                : "Transaction saved successfully!"
        );

    } catch (error) {
        console.error("Save transaction error:", error);

        showToast("Could not save transaction.");

    } finally {
        if (submitButton) submitButton.disabled = false;
    }
});


// ==========================================
// 13. ADD BUTTON
// ==========================================

$("addTransactionBtn").addEventListener("click", openModal);


// ==========================================
// 14. CLOSE MODAL BUTTONS
// ==========================================

$("closeModal").addEventListener("click", closeModal);

$("cancelModal").addEventListener("click", closeModal);

$("modalBackdrop").addEventListener("click", event => {
    if (event.target === $("modalBackdrop")) {
        closeModal();
    }
});


// ==========================================
// 15. EDIT AND DELETE TRANSACTIONS
// ==========================================

document.addEventListener("click", async event => {
    if (!event.target.closest("#transactionRows, #allTransactionRows, #salesRows, #expensesRows")) {
        return;
    }

    // EDIT TRANSACTION

    const editButton = event.target.closest(".edit-transaction");

    if (editButton) {
        const transactionId = editButton.dataset.id;

        const transaction = transactions.find(
            t => String(t.id) === String(transactionId)
        );

        if (!transaction) return;

        openModal();

        editingTransactionId = transaction.id;

        $("modalTitle").textContent = "Edit Transaction";

        $("transactionName").value = transaction.name;

        $("transactionAmount").value = transaction.amount;

        $("transactionType").value = transaction.type;

        $("transactionCategory").value = transaction.category;

        $("transactionDate").value = transaction.date;

        return;
    }


    // DELETE TRANSACTION

    const deleteButton = event.target.closest(".delete-transaction");

    if (!deleteButton) return;

    const transactionId = deleteButton.dataset.id;

    const confirmed = confirm(
        "Are you sure you want to delete this transaction?"
    );

    if (!confirmed) return;

    const { error } = await supabase
        .from("transactions")
        .delete()
        .eq("id", transactionId)
        .eq("business_id", currentBusinessId);

    if (error) {
        console.error("Delete transaction error:", error);

        showToast("Could not delete transaction.");

        return;
    }

    await loadSupabaseTransactions();

    showToast("Transaction deleted successfully!");
});


// ==========================================
// 16. OTHER DASHBOARD BUTTONS
// ==========================================

$("periodSelect").addEventListener("change", renderDashboard);

$("menuBtn").addEventListener("click", () => {
    $("sidebar").classList.toggle("open");
});




// ==========================================
// 17. START APPLICATION
// ==========================================

async function startApp() {
    try {
        await initializeApp();

        if (!currentBusinessId || !currentUser) return;

        await loadSupabaseTransactions();

    } catch (error) {
        console.error("Application initialization error:", error);

        showToast("Could not start ShaktiKhata.");
    }
}

startApp();

// ==========================================
// SHAKTIKHATA - SIDEBAR PAGE NAVIGATION
// ==========================================

const navLinks = document.querySelectorAll('.nav-link[data-page]');
const breadcrumbPage = document.getElementById('breadcrumbPage');

const pageTitles = {
    'Dashboard': 'Good morning! ✦',
    'Transactions': 'Transactions',
    'Sales': 'Sales',
    'Expenses': 'Expenses',
    'Partners': 'Partners',
    'Reports': 'Reports',
    'AI Business Advisor': 'AI Business Advisor'
};


function showPage(pageName) {
    const selectedPage = document.getElementById(`page-${pageName}`)
    console.log("Clicked page:", pageName);
console.log("Found page:", selectedPage);;

    // Check whether the page exists BEFORE hiding anything
    if (!selectedPage) {
        console.warn(`Page not created yet: ${pageName}`);
        return;
    }

    const pages = document.querySelectorAll('.page-section');

    pages.forEach(page => {
        page.classList.remove('active');
        page.hidden = true;
    });

    selectedPage.hidden = false;
    selectedPage.classList.add('active');

    navLinks.forEach(link => {
        link.classList.toggle(
            'active',
            link.dataset.page === pageName
        );
    });

    if (breadcrumbPage) {
        breadcrumbPage.textContent = pageName;
    }

    const pageTitle = document.getElementById('pageTitle');

    if (pageTitle && pageTitles[pageName]) {
        pageTitle.textContent = pageTitles[pageName];
    }

    document.getElementById('sidebar')?.classList.remove('open');
}


// Sidebar button clicks
navLinks.forEach(link => {
    link.addEventListener('click', () => {
        showPage(link.dataset.page);
    });
});
// Transactions page - Add Transaction button

const transactionsAddBtn = document.getElementById('transactionsAddBtn');

if (transactionsAddBtn) {
    transactionsAddBtn.addEventListener('click', () => {
        document.getElementById('addTransactionBtn')?.click();
    });
}

// Dashboard - View All button
const viewAllBtn = document.getElementById('viewAllBtn');

if (viewAllBtn) {
    viewAllBtn.addEventListener('click', () => {
        showPage('Transactions');
    });
}
// SALES PAGE - ADD SALE BUTTON

const salesAddBtn = document.getElementById("salesAddBtn");

if (salesAddBtn) {
    salesAddBtn.addEventListener("click", () => {
        openModal();

        $("transactionType").value = "sale";
        $("modalTitle").textContent = "Add Sale";
        $("transactionCategory").value = "Sales";
    });
}
const expensesAddBtn = document.getElementById("expensesAddBtn");

if (expensesAddBtn) {
    expensesAddBtn.addEventListener("click", () => {
        openModal();

        $("transactionType").value = "expense";
        $("modalTitle").textContent = "Add Expense";
        $("transactionCategory").value = "Other";
    });
}