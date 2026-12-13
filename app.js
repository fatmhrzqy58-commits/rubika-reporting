// آدرس Worker را پس از انتشار در این قسمت قرار دهید.
const WORKER_URL = "https://YOUR-WORKER.YOUR-SUBDOMAIN.workers.dev";

const form = document.getElementById("reportForm");
const button = document.getElementById("submitButton");
const statusBox = document.getElementById("status");
const evidenceInput = document.getElementById("evidence");

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  statusBox.textContent = "";
  statusBox.className = "status";

  if (WORKER_URL.includes("YOUR-WORKER")) {
    statusBox.textContent = "اتصال سرور هنوز تنظیم نشده است. ابتدا مراحل راه‌اندازی را انجام دهید.";
    statusBox.classList.add("error");
    return;
  }

  const file = evidenceInput.files[0];
  if (file && (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024)) {
    statusBox.textContent = "فقط تصویر JPG، PNG یا WEBP تا حداکثر ۵ مگابایت مجاز است.";
    statusBox.classList.add("error");
    return;
  }

  const data = new FormData(form);
  button.disabled = true;
  button.classList.add("loading");

  try {
    const response = await fetch(WORKER_URL, { method: "POST", body: data });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "ارسال گزارش ناموفق بود.");

    form.reset();
    statusBox.textContent = "گزارش شما با موفقیت ارسال شد. با تشکر از همراهی شما.";
    statusBox.classList.add("success");
  } catch (error) {
    statusBox.textContent = error.message || "خطا در ارتباط با سرور. لطفاً دوباره تلاش کنید.";
    statusBox.classList.add("error");
  } finally {
    button.disabled = false;
    button.classList.remove("loading");
  }
});
