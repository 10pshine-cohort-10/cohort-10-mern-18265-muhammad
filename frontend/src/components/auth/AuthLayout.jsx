import AuthBranding from "./AuthBranding";

function AuthLayout({ children }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-ivory sm:bg-parchment sm:p-6 lg:p-8">
      <div className="w-full max-w-[520px] overflow-hidden bg-ivory sm:rounded-card sm:border sm:border-paper-border sm:shadow-xl sm:shadow-ink/5 lg:grid lg:min-h-[clamp(600px,calc(100dvh-4rem),760px)] lg:max-w-[1120px] lg:grid-cols-2">
        <section
          aria-label="Authentication"
          className="flex min-w-0 flex-col justify-center px-5 py-8 sm:px-10 sm:py-12 xl:px-16"
        >
          <div className="mx-auto w-full max-w-[400px]">
            <p
              lang="ur"
              dir="rtl"
              className="mb-6 ml-auto w-fit font-urdu text-3xl leading-[2.2] font-semibold text-burgundy lg:hidden"
            >
              نقطہ
            </p>
            {children}
          </div>
        </section>
        <AuthBranding />
      </div>
    </main>
  );
}

export default AuthLayout;