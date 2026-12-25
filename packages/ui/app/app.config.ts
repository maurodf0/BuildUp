export default defineAppConfig({
  ui: {
    colors: { primary: 'tone', neutral: 'ash' },
    icons: { close: 'i-lucide-x', loading: 'i-lucide-loader-circle' },
    button: {
      slots: { base: 'rounded-full font-semibold transition-colors duration-100' },
      variants: { size: { xl: { base: 'min-h-14 px-5 text-lg', leadingIcon: 'size-5' }, lg: { base: 'min-h-12 px-4 text-base', leadingIcon: 'size-5' } } },
      // Il bottone pieno resta acceso anche nel tema scuro.
      compoundVariants: [{ color: 'primary', variant: 'solid', class: 'tone-button text-white hover:bg-(--tone) active:bg-(--tone) disabled:bg-(--tone) aria-disabled:bg-(--tone) hover:brightness-95 active:brightness-85 transition-[filter]' }],
      defaultVariants: { size: 'lg' },
    },
    slideover: {
      slots: {
        overlay: 'bg-black/50',
        content: 'bg-elevated divide-y-0 ring-0',
        header: 'min-h-0 pt-5 pb-3 px-5 items-start',
        title: 'text-xl font-semibold text-highlighted',
        description: 'text-base text-muted mt-1',
        body: 'px-5 pt-1 pb-6',
        footer: 'px-5 pt-3 pb-[max(1.25rem,var(--inset-bottom))]',
        close: 'top-3 end-3 size-12 justify-center',
      },
      variants: { side: { bottom: { content: 'max-h-[85dvh] rounded-t-3xl mx-auto max-w-xl' } } },
    },
  },
})
