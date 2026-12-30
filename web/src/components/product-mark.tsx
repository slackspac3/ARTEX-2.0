// The adjacent product name or accessible link labels this decorative symbol.
export function ProductMark({ className }: { readonly className: string }) {
  return <img src="/brand-mark.svg" alt="" width={100} height={50} className={`block h-auto shrink-0 ${className}`} />;
}
