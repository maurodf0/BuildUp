export default defineAppConfig({
  ui: {
    // Il pannello è più denso dell'app: stessa pelle, misure da scrivania.
    button: { defaultVariants: { size: 'md' } },
    modal: { slots: { overlay: 'bg-black/50', content: 'bg-elevated divide-y-0 ring-0 rounded-2xl', header: 'pb-0 sm:pb-0', title: 'text-lg font-semibold', description: 'text-muted', footer: 'justify-end pt-0 sm:pt-0' } },
    input: { slots: { base: 'rounded-lg' }, defaultVariants: { size: 'lg' } },
    textarea: { slots: { base: 'rounded-lg' }, defaultVariants: { size: 'lg' } },
    select: { slots: { base: 'rounded-lg' }, defaultVariants: { size: 'lg' } },
    formField: { slots: { label: 'font-medium text-highlighted' } },
    tooltip: { slots: { content: 'h-auto py-1.5 max-w-72 text-pretty' } },
  },
})
