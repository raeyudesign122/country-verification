import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "سياسة الخصوصية والشفافية | التحقق من الدولة",
  description:
    "توضيح شفاف حول كيفية عمل أداة التحقق من الدولة وعدم تخزين أي بيانات شخصية.",
};

export default function PrivacyPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-white px-4 py-12">
      <article className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-7 shadow-[0_12px_40px_-18px_rgba(15,23,42,0.1)] sm:p-9">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <h1 className="text-xl font-bold text-slate-900">
            سياسة الخصوصية والشفافية
          </h1>
          <Link
            href="/"
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
          >
            العودة للفحص
          </Link>
        </div>

        <div className="mt-6 space-y-5 text-sm leading-relaxed text-slate-600">
          <section>
            <h2 className="mb-1.5 font-semibold text-slate-900">
              1. ما الذي يفعله هذا الموقع؟
            </h2>
            <p>
              هذه أداة بسيطة ومفتوحة المصدر تتحقق فقط مما إذا كان اتصال الإنترنت
              الحالي يظهر كأنه صادر من العراق أو من خارج العراق، وتعرض النتيجة
              فوراً دون عرض عنوان IP أو المدينة أو أي تفاصيل شخصية.
            </p>
          </section>

          <section>
            <h2 className="mb-1.5 font-semibold text-slate-900">
              2. ما الذي لا نجمعه ولا نطلبه أبداً؟
            </h2>
            <ul className="list-disc space-y-1 pr-5">
              <li>لا توجد قاعدة بيانات ولا يتم حفظ سجل للزيارات أو عناوين IP.</li>
              <li>لا توجد ملفات تعريف ارتباط (Cookies) ولا تخزين في المتصفح.</li>
              <li>لا توجد إعلانات أو أدوات تتبع أو سكربتات تحليلات خارجية.</li>
              <li>
                لا يطلب الموقع أي حساب، كلمة مرور، رقم هاتف، بريد إلكتروني،
                تنزيل ملفات، أو صلاحيات جهاز (مثل GPS أو الكاميرا).
              </li>
            </ul>
          </section>

          <section>
            <h2 className="mb-1.5 font-semibold text-slate-900">
              3. كيف يعمل الفحص تقنياً؟
            </h2>
            <p>
              عند فتح الصفحة، يُرسل المتصفح طلباً مؤقتاً إلى الخادم مع منع
              التخزين المؤقت (<code dir="ltr">Cache-Control: no-store, private</code>).
              يستعلم الخادم مؤقتاً عن رمز الدولة فقط في الذاكرة ثم يُعيد نتيجة
              مختصرة ويتخلص من كل البيانات المؤقتة فوراً.
            </p>
          </section>

          <section>
            <h2 className="mb-1.5 font-semibold text-slate-900">
              4. ملاحظة شفافية مهمة
            </h2>
            <p>
              بينما لا يقوم هذا التطبيق بتخزين أو تسجيل بيانات الزوار، قد تحتفظ
              منصة الاستضافة (Vercel) ومزودو فحص الشبكة الخارجيون بسجلات تشغيلية
              تقنية بشكل مستقل وفق سياساتهم. كما أن الفحص يقدّر الدولة المرتبطة
              بالاتصال الحالي فقط ولا يُعدّ إثباتاً للجنسية أو الهوية.
            </p>
          </section>

          <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <p className="text-xs text-slate-600">
              يمكن لأي مختص أمني مراجعة الكود المصدري الكامل للموقع للتحقق من
              عمله:
            </p>
            <a
              href="https://github.com/raeyudesign122/country-verification"
              target="_blank"
              rel="noopener noreferrer"
              dir="ltr"
              className="mt-1.5 inline-block font-mono text-xs font-medium text-emerald-700 underline underline-offset-4 hover:text-emerald-800"
            >
              github.com/raeyudesign122/country-verification
            </a>
          </section>
        </div>
      </article>
    </main>
  );
}
