function TextField({ id, label, icon: Icon, trailing, error, ...inputProps }) {
  const errorId = `${id}-error`;

  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-medium text-ink">
        {label}
      </label>
      <div className="relative">
        <Icon
          aria-hidden="true"
          strokeWidth={1.75}
          className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-sepia/70"
        />
        <input
          {...inputProps}
          id={id}
          name={id}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={`h-12 w-full rounded-btn border bg-ivory pl-11 text-base text-ink outline-none transition-colors placeholder:text-sepia/60 read-only:opacity-60 focus:border-burgundy focus:ring-2 focus:ring-burgundy/15 sm:text-sm ${
            trailing ? "pr-14" : "pr-4"
          } ${error ? "border-burgundy/70" : "border-paper-border"}`}
        />
        {trailing}
      </div>
      {error && (
        <p id={errorId} className="mt-1.5 text-xs text-burgundy">
          {error}
        </p>
      )}
    </div>
  );
}

export default TextField;
