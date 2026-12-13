const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json; charset=utf-8"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders });
}

function safeFileName(name) {
  const cleaned = String(name || "evidence").normalize("NFKD")
    .replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
  return cleaned || "evidence";
}

async function uploadEvidence(file, env) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  const content = btoa(binary);
  const path = `reports-evidence/${Date.now()}-${safeFileName(file.name)}`;
  const url = `https://api.github.com/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/contents/${path.split("/").map(encodeURIComponent).join("/")}`;

  const response = await fetch(url, {
    method: "PUT",
    headers: {
      "Accept": "application/vnd.github+json",
      "Authorization": `Bearer ${env.GITHUB_TOKEN}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "rubika-report-form"
    },
    body: JSON.stringify({
      message: "Add report evidence",
      content
    })
  });
  if (!response.ok) throw new Error("evidence-upload-failed");
  const result = await response.json();
  return result.content?.html_url;
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
    if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

    let form;
    try { form = await request.formData(); }
    catch { return json({ error: "فرم ارسالی معتبر نیست." }, 400); }

    if (form.get("website")) return json({ ok: true });

    const name = String(form.get("name") || "").trim();
    const rubika = String(form.get("rubika") || "").trim();
    const reportType = String(form.get("reportType") || "").trim();
    const message = String(form.get("message") || "").trim();

    if (!name || !rubika || !reportType || !message) {
      return json({ error: "لطفاً همه فیلدهای ضروری را تکمیل کنید." }, 400);
    }
    if (name.length > 100 || rubika.length > 300 || message.length > 10000) {
      return json({ error: "طول یکی از فیلدها بیش از حد مجاز است." }, 400);
    }
    if (!["حساب کاربری", "کانال", "گروه"].includes(reportType)) {
      return json({ error: "نوع گزارش معتبر نیست." }, 400);
    }

    let evidenceUrl = "";
    const evidence = form.get("evidence");
    if (evidence && typeof evidence === "object" && evidence.size > 0) {
      const allowed = ["image/jpeg", "image/png", "image/webp"];
      if (!allowed.includes(evidence.type) || evidence.size > 5 * 1024 * 1024) {
        return json({ error: "تصویر باید JPG، PNG یا WEBP و حداکثر ۵ مگابایت باشد." }, 400);
      }
      try {
        evidenceUrl = await uploadEvidence(evidence, env);
      } catch {
        return json({ error: "ذخیره تصویر انجام نشد. دسترسی Contents توکن GitHub را بررسی کنید." }, 502);
      }
    }

    const issueBody = [
      "### اطلاعات گزارش",
      `- **نام گزارش‌دهنده:** ${name}`,
      `- **آیدی یا لینک روبیکا:** ${rubika}`,
      `- **نوع مورد گزارش‌شده:** ${reportType}`,
      `- **زمان دریافت:** ${new Date().toISOString()}`,
      "",
      "### توضیحات",
      message,
      "",
      evidenceUrl ? `### تصویر مدرک\n[مشاهده تصویر در مخزن خصوصی](${evidenceUrl})` : "### تصویر مدرک\nتصویری پیوست نشده است.",
      "",
      "---",
      "_این Issue به‌صورت خودکار از سامانه ثبت گزارشات فیلترینگ روبیکا ایجاد شده است._"
    ].join("\n");

    const issueUrl = `https://api.github.com/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/issues`;
    const ghResponse = await fetch(issueUrl, {
      method: "POST",
      headers: {
        "Accept": "application/vnd.github+json",
        "Authorization": `Bearer ${env.GITHUB_TOKEN}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "rubika-report-form"
      },
      body: JSON.stringify({
        title: `[گزارش روبیکا] ${reportType} - ${name}`.slice(0, 240),
        body: issueBody
      })
    });

    if (!ghResponse.ok) {
      return json({ error: "ثبت گزارش در گیت‌هاب انجام نشد. مدیر سایت باید تنظیمات اتصال را بررسی کند." }, 502);
    }
    const issue = await ghResponse.json();
    return json({ ok: true, issueNumber: issue.number });
  }
};
