
import { supabase } from './supabase.js';

// ==========================================
// 1. GLOBAL VARIABLES
// ==========================================

let transactions = [];
let currentUser = null;
let currentBusinessId = null;
let editingTransactionId = null;
let partners = [];
let partnerShares = [];
let editingPartnerId = null;

function $(id) {
    return document.getElementById(id);
}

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
    renderAIAdvisor();

    return true;
}
// ==========================================
// PARTNERS - LOAD FROM SUPABASE
// ==========================================

async function loadSupabasePartners() {
    if (!currentBusinessId) return false;

    const { data: partnerData, error: partnerError } = await supabase
        .from("partners")
        .select("*")
        .eq("business_id", currentBusinessId)
        .order("created_at", { ascending: true });

    if (partnerError) {
        console.error("Partners loading error:", partnerError);
        showToast("Could not load partners.");
        return false;
    }

    const { data: shareData, error: shareError } = await supabase
        .from("partner_shares")
        .select("*")
        .eq("business_id", currentBusinessId);

    if (shareError) {
        console.error("Partner shares loading error:", shareError);
        showToast("Could not load partner shares.");
        return false;
    }

    partners = partnerData || [];
partnerShares = shareData || [];

renderPartnersPage();
renderDashboardPartners();
renderAIAdvisor();

return true;
}

// ==========================================
// PARTNERS - RENDER PAGE
// ==========================================

function renderPartnersPage() {
    const list = $("partnersList");
    if (!list) return;

    const totalProfit = transactions.reduce((total, item) => {
        if (item.type === "sale") return total + item.amount;
        if (item.type === "expense") return total - item.amount;
        return total;
    }, 0);

    const distributedShare = partnerShares.reduce(
        (total, share) => total + Number(share.share_percentage || 0),
        0
    );

    $("partnersTotalCount").textContent = partners.length;
    $("partnersTotalProfit").textContent = money(totalProfit);
    $("partnersDistributedShare").textContent =
        `${distributedShare.toFixed(2)}%`;

    if (partners.length === 0) {
        list.innerHTML = `
            <div class="empty-state">
                No partners added yet. Add your first partner!
            </div>
        `;
        return;
    }

    list.innerHTML = partners.map(partner => {
        const share = partnerShares.find(
            item => item.partner_id === partner.id
        );

        const percentage = Number(share?.share_percentage || 0);

        const safeName = String(partner.name || "").replace(
            /[&<>"']/g,
            char => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            })[char]
        );

        const safeContact = String(partner.contact || "").replace(
            /[&<>"']/g,
            char => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            })[char]
        );

        return `
            <div class="transaction-row">
                <div>
                    <strong>${safeName}</strong>
                    <p>${safeContact || "No contact added"}</p>
                </div>
                <div>
                    <strong>${percentage}%</strong>
                    <p>Profit share</p>
                </div>
            </div>
        `;
    }).join("");
}

function renderDashboardPartners() {
    const list = $("dashboardPartnersList");
    if (!list) return;

    const profit = transactions.reduce((total, item) => {
        if (item.type === "sale") return total + Number(item.amount || 0);
        if (item.type === "expense") return total - Number(item.amount || 0);
        return total;
    }, 0);

    $("shareTotal").textContent = money(Math.max(0, profit));

    if (!partners.length) {
        list.innerHTML = `
            <div class="empty-state">
                No partners added yet.
            </div>
        `;
        return;
    }

    list.innerHTML = partners.map((partner, index) => {
        const share = partnerShares.find(
            item => item.partner_id === partner.id
        );

        const percentage = Number(share?.share_percentage || 0);
        const amount = Math.max(0, profit) * percentage / 100;

        const safeName = String(partner.name || "").replace(
            /[&<>"']/g,
            char => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            })[char]
        );

        return `
            <div class="partner-row">
                <div class="partner-person">
                    <span class="partner-avatar">
                        ${index + 1}
                    </span>
                    <span>
                        <strong>${safeName}</strong>
                        <small>${percentage}% share</small>
                    </span>
                </div>
                <strong>${money(amount)}</strong>
            </div>
        `;
    }).join("");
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
// AI BUSINESS ADVISOR - LIVE BUSINESS DATA
// ==========================================

function renderAIAdvisor() {

    // 1. CUSTOMER NAME
    const nameElement = $("aiCustomerName");

    if (nameElement && currentUser) {
        const metadata = currentUser.user_metadata || {};

        const customerName =
            metadata.full_name ||
            metadata.name ||
            metadata.display_name ||
            currentUser.email?.split("@")[0] ||
            "there";

        nameElement.textContent = customerName;
    }

    // 2. CALCULATE REAL FINANCIAL TOTALS
    const sum = totals(transactions);
    const profit = sum.sale - sum.expense;

    if ($("aiSales")) {
        $("aiSales").textContent = money(sum.sale);
    }

    if ($("aiExpenses")) {
        $("aiExpenses").textContent = money(sum.expense);
    }

    if ($("aiProfit")) {
        $("aiProfit").textContent = money(profit);
    }

    if ($("aiInvestment")) {
        $("aiInvestment").textContent = money(sum.investment);
    }

    if ($("aiDistributionProfit")) {
        $("aiDistributionProfit").textContent =
            money(Math.max(0, profit));
    }

    // 3. PARTNER PROFIT SHARES
    const partnerContainer = $("aiPartnerInsights");

    if (partnerContainer) {

        if (!partners.length) {
            partnerContainer.innerHTML = `
                <div class="ai-insight">
                    <span class="ai-insight-icon">♧</span>
                    <div>
                        <strong>No partners added yet</strong>
                        <p>Add partners to see their profit-sharing details.</p>
                    </div>
                </div>
            `;
        } else {

            partnerContainer.innerHTML = partners.map(partner => {

                const share = partnerShares.find(
                    item => item.partner_id === partner.id
                );

                const percentage = Number(
                    share?.share_percentage || 0
                );

                const amount =
                    Math.max(0, profit) * percentage / 100;

                return `
                    <div class="ai-insight">
                        <span class="ai-insight-icon">♧</span>
                        <div>
                            <strong>${escapeHtml(partner.name)}</strong>
                            <p>${percentage}% profit share</p>
                        </div>
                        <strong>${money(amount)}</strong>
                    </div>
                `;
            }).join("");
        }
    }

    // 4. SMART FINANCIAL INSIGHTS
    const insightsContainer = $("aiSmartInsights");

    if (insightsContainer) {

        const salesCount = transactions.filter(
            t => t.type === "sale"
        ).length;

        const expenseCount = transactions.filter(
            t => t.type === "expense"
        ).length;

        if (!transactions.length) {

            insightsContainer.innerHTML = `
                <div class="ai-insight">
                    <span class="ai-insight-icon">✧</span>
                    <div>
                        <strong>Your business dashboard is ready</strong>
                        <p>Add your first transaction to generate financial summaries.</p>
                    </div>
                </div>
            `;

        } else {

            const profitMessage = profit > 0
                ? `Your recorded sales exceed expenses by ${money(profit)}.`
                : profit < 0
                    ? `Your recorded expenses exceed sales by ${money(Math.abs(profit))}.`
                    : "Your recorded sales and expenses are currently equal.";

            insightsContainer.innerHTML = `
                <div class="ai-insight">
                    <span class="ai-insight-icon">₹</span>
                    <div>
                        <strong>Profit and loss snapshot</strong>
                        <p>${profitMessage}</p>
                    </div>
                </div>

                <div class="ai-insight">
                    <span class="ai-insight-icon">↗</span>
                    <div>
                        <strong>Sales activity</strong>
                        <p>You have recorded ${salesCount} sales transactions.</p>
                    </div>
                </div>

                <div class="ai-insight">
                    <span class="ai-insight-icon">↘</span>
                    <div>
                        <strong>Expense activity</strong>
                        <p>You have recorded ${expenseCount} expense transactions.</p>
                    </div>
                </div>
            `;
        }
    }
}
// 5. BUSINESS PERFORMANCE CHART
const chartContainer = $("aiPerformanceChart");

if (chartContainer) {
    if (!transactions.length) {
        chartContainer.innerHTML = `
            <div class="ai-chart-empty">
                Your performance chart will appear once you add transactions.
            </div>`;
    } else {
        const sales = transactions
            .filter(t => t.type === "sale")
            .reduce((sum, t) => sum + Number(t.amount || 0), 0);

        const expenses = transactions
            .filter(t => t.type === "expense")
            .reduce((sum, t) => sum + Number(t.amount || 0), 0);

        const maxValue = Math.max(sales, expenses, 1);
        const salesHeight = (sales / maxValue) * 100;
        const expenseHeight = (expenses / maxValue) * 100;

        chartContainer.innerHTML = `
            <div class="ai-chart-bars">
                <div class="ai-chart-column">
                    <div class="ai-chart-value">${money(sales)}</div>
                    <div class="ai-chart-bar sales-bar"
                         style="height:${Math.max(salesHeight, 3)}%"></div>
                    <span>Sales</span>
                </div>
                <div class="ai-chart-column">
                    <div class="ai-chart-value">${money(expenses)}</div>
                    <div class="ai-chart-bar expense-bar"
                         style="height:${Math.max(expenseHeight, 3)}%"></div>
                    <span>Expenses</span>
                </div>
            </div>`;
    }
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
        await loadSupabasePartners();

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

// ==========================================
// PARTNERS - ADD PARTNER
// ==========================================

const partnerModal = $("partnerModal");
const partnerForm = $("partnerForm");

$("addPartnerBtn")?.addEventListener("click", () => {
    editingPartnerId = null;

    partnerForm?.reset();

    $("partnerModalTitle").textContent = "Add New Partner";
    partnerModal.hidden = false;
});

function closePartnerModal() {
    partnerModal.hidden = true;
    partnerForm?.reset();
    editingPartnerId = null;
}

$("closePartnerModal")?.addEventListener("click", closePartnerModal);
$("cancelPartnerBtn")?.addEventListener("click", closePartnerModal);

partnerForm?.addEventListener("submit", async (event) => {
    event.preventDefault();

    const name = $("partnerName").value.trim();
    const contact = $("partnerContact").value.trim();
    const percentage = Number($("partnerPercentage").value);

    if (!name) {
        showToast("Please enter partner name.");
        return;
    }

    if (
        $("partnerPercentage").value.trim() === "" ||
        !Number.isFinite(percentage) ||
        percentage < 0 ||
        percentage > 100
    ) {
        showToast("Enter a valid share between 0 and 100.");
        return;
    }

    const existingShare = partnerShares.reduce(
        (total, share) => total + Number(share.share_percentage || 0),
        0
    );

    if (existingShare + percentage > 100) {
        showToast("Combined partner shares cannot exceed 100%.");
        return;
    }

    if (!currentBusinessId) {
        showToast("Business workspace not connected.");
        return;
    }

    const saveButton = partnerForm.querySelector(
        'button[type="submit"]'
    );

    if (saveButton) saveButton.disabled = true;

    try {
        const { data: newPartner, error: partnerError } = await supabase
            .from("partners")
            .insert({
                business_id: currentBusinessId,
                name,
                contact
            })
            .select()
            .single();

        if (partnerError) throw partnerError;

        const { error: shareError } = await supabase
            .from("partner_shares")
            .upsert({
                business_id: currentBusinessId,
                partner_id: newPartner.id,
                share_percentage: percentage
            }, {
                onConflict: "business_id,partner_id"
            });

        if (shareError) {
            console.error("Partner share saving error:", shareError);
            showToast("Partner added, but share could not be saved.");
        } else {
            showToast("Partner added successfully!");
        }

        closePartnerModal();
        await loadSupabasePartners();

    } catch (error) {
        console.error("Partner saving error:", error);
        showToast(error.message || "Could not save partner.");
    } finally {
        if (saveButton) saveButton.disabled = false;
    }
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
// ==========================================
// AI ADVISOR - QUICK ACTION BUTTONS
// ==========================================

const aiStartChat = $("aiStartChat");
const aiChatPanel = $("aiChatPanel");
const aiChatInput = $("aiChatInput");

if (aiStartChat && aiChatPanel) {
    aiStartChat.addEventListener("click", () => {
        aiChatPanel.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

        aiChatInput?.focus();
    });
}

document.querySelectorAll("[data-ai-question]").forEach(button => {
    button.addEventListener("click", () => {
        if (!aiChatInput || !aiChatPanel) return;

        aiChatInput.value = button.dataset.aiQuestion;

        aiChatPanel.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

        aiChatInput.focus();
    });
});
// ==========================================
// AI ADVISOR - CHAT PLACEHOLDER
// ==========================================


function getAIAdvisorResponse(question) {
    const q = question.toLowerCase().trim();

    const salesTransactions = transactions.filter(t => t.type === "sale");
    const expenseTransactions = transactions.filter(t => t.type === "expense");
    const investmentTransactions = transactions.filter(t => t.type === "investment");

    const sales = salesTransactions.reduce((sum, t) => sum + Number(t.amount || 0), 0);
    const expenses = expenseTransactions.reduce((sum, t) => sum + Number(t.amount || 0), 0);
    const investments = investmentTransactions.reduce((sum, t) => sum + Number(t.amount || 0), 0);

    const profit = sales - expenses;

    // DATE-WISE ANALYSIS
    const now = new Date();
    let period = null;
    let periodName = "";

    if (/\btoday\b|\btonight\b/.test(q)) {
        period = "today";
        periodName = "today";
    } else if (/\bthis month\b|\bcurrent month\b/.test(q)) {
        period = "month";
        periodName = "this month";
    } else if (/\bthis year\b|\bcurrent year\b/.test(q)) {
        period = "year";
        periodName = "this year";
    }

    if (period) {
        const filtered = transactions.filter(t => {
            if (!t.date) return false;

            // Database dates are YYYY-MM-DD.
            const date = new Date(`${t.date}T00:00:00`);
            if (Number.isNaN(date.getTime())) return false;

            if (period === "today") {
                return t.date === localDateString(now);
            }

            if (period === "month") {
                return date.getMonth() === now.getMonth() &&
                       date.getFullYear() === now.getFullYear();
            }

            return date.getFullYear() === now.getFullYear();
        });

        const periodSales = filtered
            .filter(t => t.type === "sale")
            .reduce((sum, t) => sum + Number(t.amount || 0), 0);

        const periodExpenses = filtered
            .filter(t => t.type === "expense")
            .reduce((sum, t) => sum + Number(t.amount || 0), 0);

        const periodInvestments = filtered
            .filter(t => t.type === "investment")
            .reduce((sum, t) => sum + Number(t.amount || 0), 0);

        const periodProfit = periodSales - periodExpenses;

        return `Your business performance for ${periodName}:

Sales: ${money(periodSales)}
Expenses: ${money(periodExpenses)}
Calculated profit: ${money(periodProfit)}
Investments: ${money(periodInvestments)}
Total transactions: ${filtered.length}

This report uses your recorded transactions for ${periodName}.`;
    }

    if (transactions.length === 0) {
        return "I don't have any recorded transactions to analyse yet. Add transactions to get your business report.";
    }

    // SALES
    if (/\bsales?\b|\brevenue\b/.test(q)) {
        return `Your recorded sales total ${money(sales)} across ${salesTransactions.length} transactions.`;
    }

    // EXPENSES
    if (/\bexpenses?\b|\bspending\b|\bcosts?\b/.test(q)) {
        return `Your recorded expenses total ${money(expenses)} across ${expenseTransactions.length} transactions.`;
    }

    // PROFIT
    if (/\bprofit\b|\bearnings?\b|\bperformance\b|\bperformed\b/.test(q)) {
        return `Your business performance:

Sales: ${money(sales)}
Expenses: ${money(expenses)}
Calculated profit: ${money(profit)}

Profit here means recorded sales minus recorded expenses.`;
    }

    // INVESTMENTS
    if (/\binvestments?\b/.test(q)) {
        return `Your recorded business investments total ${money(investments)} across ${investmentTransactions.length} transactions.`;
    }
    // CATEGORY-WISE EXPENSE ANALYSIS
if (
    q.includes("category") ||
    q.includes("breakdown") ||
    q.includes("highest expense") ||
    q.includes("spent on")
) {
    if (!expenseTransactions.length) {
        return "No expense transactions are recorded yet.";
    }

    const categoryTotals = {};

    expenseTransactions.forEach(t => {
        const category = t.category || "Other";

        categoryTotals[category] =
            (categoryTotals[category] || 0) +
            Number(t.amount || 0);
    });

    const sortedCategories = Object.entries(categoryTotals)
        .sort((a, b) => b[1] - a[1]);

    return `Your expense breakdown:

${sortedCategories.map(([category, amount], index) =>
    `${index + 1}. ${category}: ${money(amount)}`
).join("\n")}

Highest expense category: ${sortedCategories[0][0]}
Total expenses: ${money(expenses)}`;
}

    // PARTNERS
    if (/\bpartners?\b|\bshares?\b/.test(q)) {
        if (!partners.length) {
            return "You haven't added any business partners yet.";
        }

        return partners.map(partner => {
            const share = partnerShares.find(
                item => item.partner_id === partner.id
            );

            const percentage = Number(share?.share_percentage || 0);
            const amount = Math.max(0, profit) * percentage / 100;

            return `${partner.name}: ${percentage}% share, approximately ${money(amount)} based on current calculated profit.`;
        }).join("\n");
    }

    // GENERAL BUSINESS OVERVIEW
    if (/\bsummary\b|\boverview\b|\bbusiness\b|\bchart\b/.test(q)) {
        return `Here is your business overview:

Sales: ${money(sales)}
Expenses: ${money(expenses)}
Calculated profit: ${money(profit)}
Investments: ${money(investments)}

Total recorded transactions: ${transactions.length}`;
    }

    return `I can analyse your recorded business data.

Try asking:
• How did my business perform today?
• What were my sales this month?
• Summarise my expenses.
• What is my current profit?
• How much have I invested?
• Give me my business overview.
• Show my partner shares.`;
}

const aiChatForm = $("aiChatForm");
if (aiChatInput) {
    aiChatInput.addEventListener("keydown", (event) => {
        if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            aiChatForm?.requestSubmit();
        }
    });
}
const aiChatMessages = $("aiChatMessages");
const aiStatus = $("aiStatus");

if (aiChatForm && aiChatMessages) {
    aiChatForm.addEventListener("submit", (event) => {
        event.preventDefault();

        const question = aiChatInput?.value.trim();
        if (!question) return;

        const userMessage = document.createElement("div");
        userMessage.className = "ai-message user";
        userMessage.textContent = question;
        aiChatMessages.appendChild(userMessage);

        const assistantMessage = document.createElement("div");
        assistantMessage.className = "ai-message assistant";
        assistantMessage.textContent =
            assistantMessage.textContent = getAIAdvisorResponse(question);

        aiChatMessages.appendChild(assistantMessage);

        aiChatInput.value = "";
        aiChatMessages.scrollTop = aiChatMessages.scrollHeight;

        if (aiStatus) {
            aiStatus.textContent =
                "AI response service is awaiting configuration.";
        }
    });
}