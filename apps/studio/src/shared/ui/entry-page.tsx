import { PenLine } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

export function EntryPage({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[400px] flex-col justify-center gap-7 px-4 py-10">
      <p className="flex items-center gap-2 text-[15px] font-[620]">
        <span className="mark" aria-hidden="true">
          <PenLine />
        </span>
        {t('app.name')}
      </p>
      <section className="flex flex-col gap-5">
        <h1 className="text-[26px] leading-snug font-[680] tracking-[-0.035em]">{title}</h1>
        {children}
      </section>
    </main>
  )
}
