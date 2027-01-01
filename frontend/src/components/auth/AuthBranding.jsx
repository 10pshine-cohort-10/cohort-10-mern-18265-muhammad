import journalImage from "../../assets/nukta-journal.png";

function AuthBranding() {
  return (
    <aside aria-label="About Nukta" className="relative hidden bg-ink lg:block">
      <img
        src={journalImage}
        alt="An open handwritten journal with a fountain pen and dried rose petals"
        loading="lazy"
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-ink/95 via-ink/50 to-transparent"
      />
      <div className="relative flex h-full flex-col justify-end p-10 text-ivory xl:p-12">
        <p
          lang="ur"
          dir="rtl"
          className="w-fit font-urdu text-5xl leading-[2.2] font-semibold"
        >
          نقطہ
        </p>
        <span aria-hidden="true" className="h-0.5 w-10 rounded-full bg-brass" />
        <p className="mt-5 font-display text-3xl leading-tight font-medium xl:text-4xl">
          Every thought has a place.
        </p>
      </div>
    </aside>
  );
}

export default AuthBranding;