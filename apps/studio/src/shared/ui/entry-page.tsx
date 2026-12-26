import { Feather } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

export function EntryPage({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-7 bg-[#f7f9f8] px-4 py-10 text-[#212e30]">
      <p className="flex items-center gap-2.5 font-[Georgia,serif] text-[29px] font-semibold tracking-[-1.45px] text-[#183337]">
        <Feather
          aria-hidden
          className="size-[33px] rounded-[11px_11px_11px_4px] bg-primary p-[5px] text-white"
          strokeWidth={1.75}
        />
        {t('app.name')}
      </p>
      <section className="flex w-full max-w-md flex-col gap-6 rounded-2xl border border-[#e7ebea] bg-white p-6 sm:p-8">
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {children}
      </section>
    </main>
  )
}
