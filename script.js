const fileInput = document.getElementById("csvFile");
const fileName = document.getElementById("fileName");
const errorBox = document.getElementById("errorBox");
const loader = document.getElementById("loader");
const tableHead = document.getElementById("tableHead");
const tableBody = document.getElementById("tableBody");
const summaryBody = document.getElementById("summaryBody");
const searchInput = document.getElementById("searchInput");
const filterColumn = document.getElementById("filterColumn");
const filterValue = document.getElementById("filterValue");
const chartColumn = document.getElementById("chartColumn");
const chartType = document.getElementById("chartType");
const chartEmpty = document.getElementById("chartEmpty");
const downloadReport = document.getElementById("downloadReport");
const themeToggle = document.getElementById("themeToggle");
const themeIcon = document.getElementById("themeIcon");
const themeLabel = document.getElementById("themeLabel");

const totalRows = document.getElementById("totalRows");
const totalColumns = document.getElementById("totalColumns");
const numericColumns = document.getElementById("numericColumns");
const visibleRows = document.getElementById("visibleRows");
const sidebarRows = document.getElementById("sidebarRows");

let rawData = [];
let filteredData = [];
let columns = [];
let numericStats = [];
let sortState = { column: null, direction: "asc" };
let dataChart = null;

fileInput.addEventListener("change", handleFileUpload);
searchInput.addEventListener("input", applyFilters);
filterColumn.addEventListener("change", applyFilters);
filterValue.addEventListener("input", applyFilters);
chartColumn.addEventListener("change", renderChart);
chartType.addEventListener("change", renderChart);
downloadReport.addEventListener("click", downloadAnalyticsReport);
themeToggle.addEventListener("click", toggleTheme);

loadSavedTheme();

function handleFileUpload(event) {
  const file = event.target.files[0];
  clearError();

  if (!file) return;

  fileName.textContent = file.name;

  if (!file.name.toLowerCase().endsWith(".csv") && file.type !== "text/csv") {
    showError("Invalid file. Please upload a CSV file.");
    resetDashboard();
    return;
  }

  setLoading(true);

  Papa.parse(file, {
    header: true,
    skipEmptyLines: true,
    dynamicTyping: false,
    complete: (results) => {
      setLoading(false);

      if (results.errors.length) {
        showError(`CSV parsing error: ${results.errors[0].message}`);
        resetDashboard();
        return;
      }

      const cleanedRows = results.data.map(cleanRow).filter((row) =>
        Object.values(row).some((value) => String(value).trim() !== "")
      );

      columns = results.meta.fields?.filter(Boolean) || [];

      if (!columns.length || !cleanedRows.length) {
        showError("The CSV file does not contain usable tabular data.");
        resetDashboard();
        return;
      }

      rawData = cleanedRows;
      filteredData = [...rawData];
      sortState = { column: null, direction: "asc" };

      populateColumnControls();
      calculateStatistics();
      applyFilters();
    },
    error: (error) => {
      setLoading(false);
      showError(`Unable to read CSV file: ${error.message}`);
      resetDashboard();
    }
  });
}

function cleanRow(row) {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key.trim(), value ?? ""])
  );
}

function populateColumnControls() {
  filterColumn.innerHTML = `<option value="">All columns</option>`;
  chartColumn.innerHTML = `<option value="">Select numeric column</option>`;

  columns.forEach((column) => {
    filterColumn.appendChild(new Option(column, column));
  });
}

function calculateStatistics() {
  numericStats = columns
    .map((column) => {
      const values = rawData
        .map((row) => Number(String(row[column]).replace(/,/g, "")))
        .filter((value) => Number.isFinite(value));

      if (!values.length) return null;

      const sum = values.reduce((total, value) => total + value, 0);
      const average = sum / values.length;

      return {
        column,
        count: values.length,
        average,
        min: Math.min(...values),
        max: Math.max(...values)
      };
    })
    .filter(Boolean);

  numericStats.forEach((stat) => {
    chartColumn.appendChild(new Option(stat.column, stat.column));
  });

  if (numericStats.length) {
    chartColumn.value = numericStats[0].column;
  }

  totalRows.textContent = rawData.length;
  totalColumns.textContent = columns.length;
  numericColumns.textContent = numericStats.length;
  sidebarRows.textContent = rawData.length;

  renderSummaryTable();
}

function renderSummaryTable() {
  if (!numericStats.length) {
    summaryBody.innerHTML = `<tr><td colspan="4">No numeric data available.</td></tr>`;
    return;
  }

  summaryBody.innerHTML = numericStats
    .map(
      (stat) => `
        <tr>
          <td>${escapeHtml(stat.column)}</td>
          <td>${formatNumber(stat.average)}</td>
          <td>${formatNumber(stat.min)}</td>
          <td>${formatNumber(stat.max)}</td>
        </tr>
      `
    )
    .join("");
}

function applyFilters() {
  const searchTerm = searchInput.value.trim().toLowerCase();
  const selectedColumn = filterColumn.value;
  const filterTerm = filterValue.value.trim().toLowerCase();

  filteredData = rawData.filter((row) => {
    const searchableValues = selectedColumn ? [row[selectedColumn]] : columns.map((column) => row[column]);

    const matchesSearch =
      !searchTerm ||
      columns.some((column) => String(row[column]).toLowerCase().includes(searchTerm));

    const matchesFilter =
      !filterTerm ||
      searchableValues.some((value) => String(value).toLowerCase().includes(filterTerm));

    return matchesSearch && matchesFilter;
  });

  if (sortState.column) {
    sortRows(sortState.column, false);
    return;
  }

  renderTable();
  renderChart();
}

function renderTable() {
  visibleRows.textContent = filteredData.length;

  if (!columns.length) {
    tableHead.innerHTML = "";
    tableBody.innerHTML = `<tr><td class="empty-cell">Upload a CSV file to display data.</td></tr>`;
    return;
  }

  tableHead.innerHTML = `
    <tr>
      ${columns
        .map((column) => {
          const indicator =
            sortState.column === column ? (sortState.direction === "asc" ? " ?" : " ?") : "";
          return `<th data-column="${escapeHtml(column)}">${escapeHtml(column)}${indicator}</th>`;
        })
        .join("")}
    </tr>
  `;

  tableHead.querySelectorAll("th").forEach((header) => {
    header.addEventListener("click", () => sortRows(header.dataset.column));
  });

  if (!filteredData.length) {
    tableBody.innerHTML = `<tr><td colspan="${columns.length}" class="empty-cell">No matching rows found.</td></tr>`;
    return;
  }

  tableBody.innerHTML = filteredData
    .slice(0, 500)
    .map(
      (row) => `
        <tr>
          ${columns.map((column) => `<td>${escapeHtml(row[column])}</td>`).join("")}
        </tr>
      `
    )
    .join("");
}

function sortRows(column, toggleDirection = true) {
  if (toggleDirection) {
    sortState.direction =
      sortState.column === column && sortState.direction === "asc" ? "desc" : "asc";
    sortState.column = column;
  }

  const direction = sortState.direction === "asc" ? 1 : -1;

  filteredData.sort((a, b) => {
    const aValue = a[column];
    const bValue = b[column];
    const aNumber = Number(String(aValue).replace(/,/g, ""));
    const bNumber = Number(String(bValue).replace(/,/g, ""));

    if (Number.isFinite(aNumber) && Number.isFinite(bNumber)) {
      return (aNumber - bNumber) * direction;
    }

    return String(aValue).localeCompare(String(bValue), undefined, {
      numeric: true,
      sensitivity: "base"
    }) * direction;
  });

  renderTable();
  renderChart();
}

function renderChart() {
  const selectedColumn = chartColumn.value;

  if (!selectedColumn || !filteredData.length || typeof Chart === "undefined") {
    destroyChart();
    chartEmpty.classList.remove("hide");
    return;
  }

  const chartRows = filteredData
    .map((row, index) => ({
      label: row[columns[0]] || `Row ${index + 1}`,
      value: Number(String(row[selectedColumn]).replace(/,/g, ""))
    }))
    .filter((item) => Number.isFinite(item.value))
    .slice(0, 20);

  if (!chartRows.length) {
    destroyChart();
    chartEmpty.classList.remove("hide");
    return;
  }

  chartEmpty.classList.add("hide");

  const context = document.getElementById("dataChart").getContext("2d");
  destroyChart();

  dataChart = new Chart(context, {
    type: chartType.value,
    data: {
      labels: chartRows.map((item) => String(item.label).slice(0, 26)),
      datasets: [
        {
          label: selectedColumn,
          data: chartRows.map((item) => item.value),
          backgroundColor: [
            "#1266f1",
            "#00a676",
            "#ffb020",
            "#d92d20",
            "#7c3aed",
            "#0891b2",
            "#f97316",
            "#14b8a6"
          ],
          borderColor: "#1266f1",
          borderWidth: 2,
          tension: 0.35,
          fill: chartType.value === "line"
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: {
        duration: 900,
        easing: "easeOutQuart"
      },
      plugins: {
        legend: {
          labels: {
            color: getComputedStyle(document.body).getPropertyValue("--text")
          }
        }
      },
      scales:
        chartType.value === "doughnut"
          ? {}
          : {
              x: {
                ticks: { color: getComputedStyle(document.body).getPropertyValue("--muted") },
                grid: { color: "rgba(148, 163, 184, 0.18)" }
              },
              y: {
                ticks: { color: getComputedStyle(document.body).getPropertyValue("--muted") },
                grid: { color: "rgba(148, 163, 184, 0.18)" }
              }
            }
    }
  });
}

function downloadAnalyticsReport() {
  if (!rawData.length) {
    showError("Upload a CSV file before downloading a report.");
    return;
  }

  const reportLines = [
    "DataLens Analytics Report",
    `Generated: ${new Date().toLocaleString()}`,
    "",
    `Total rows: ${rawData.length}`,
    `Visible rows: ${filteredData.length}`,
    `Total columns: ${columns.length}`,
    `Numeric columns: ${numericStats.length}`,
    "",
    "Numeric Summary",
    "Column,Average,Minimum,Maximum,Numeric Count",
    ...numericStats.map((stat) =>
      [
        csvEscape(stat.column),
        formatNumber(stat.average),
        formatNumber(stat.min),
        formatNumber(stat.max),
        stat.count
      ].join(",")
    )
  ];

  const blob = new Blob([reportLines.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "analytics-report.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function toggleTheme() {
  document.body.classList.toggle("dark");
  const isDark = document.body.classList.contains("dark");
  localStorage.setItem("analytics-theme", isDark ? "dark" : "light");
  updateThemeButton(isDark);
  renderChart();
}

function loadSavedTheme() {
  const savedTheme = localStorage.getItem("analytics-theme");
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const useDark = savedTheme ? savedTheme === "dark" : prefersDark;
  document.body.classList.toggle("dark", useDark);
  updateThemeButton(useDark);
}

function updateThemeButton(isDark) {
  themeIcon.textContent = isDark ? "Sun" : "Moon";
  themeLabel.textContent = isDark ? "Light" : "Dark";
}

function resetDashboard() {
  rawData = [];
  filteredData = [];
  columns = [];
  numericStats = [];
  sortState = { column: null, direction: "asc" };
  fileName.textContent = "No file selected";
  totalRows.textContent = "0";
  totalColumns.textContent = "0";
  numericColumns.textContent = "0";
  visibleRows.textContent = "0";
  sidebarRows.textContent = "0";
  filterColumn.innerHTML = `<option value="">All columns</option>`;
  chartColumn.innerHTML = `<option value="">Select numeric column</option>`;
  searchInput.value = "";
  filterValue.value = "";
  renderSummaryTable();
  renderTable();
  destroyChart();
  chartEmpty.classList.remove("hide");
}

function destroyChart() {
  if (dataChart) {
    dataChart.destroy();
    dataChart = null;
  }
}

function setLoading(isLoading) {
  loader.classList.toggle("show", isLoading);
}

function showError(message) {
  errorBox.textContent = message;
  errorBox.classList.add("show");
}

function clearError() {
  errorBox.textContent = "";
  errorBox.classList.remove("show");
}

function formatNumber(value) {
  return Number(value).toLocaleString(undefined, {
    maximumFractionDigits: 2
  });
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function csvEscape(value) {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
