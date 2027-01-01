import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { ChevronRight, FileText, Folder as FolderIcon, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PathWindow, createMemory, memoriesQuery, memoryQuery } from '@/entities/drawer'
import type { DrawerFileSummary } from '@/shared/api'
import { errorMessage } from '@/shared/lib/error-message'
import { formatListDate } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { StudioBar } from '@/widgets/studio-bar'
import { intoFolders, nameOf, type Folder } from '../model/folders'
import './memories.css'

export function MemoriesPage() {
  const { t } = useTranslation()
  const memories = useQuery(memoriesQuery)
  const [creating, setCreating] = useState(false)
  return (
    <>
      <StudioBar forReader={false} />
      <main className="page flex flex-col gap-4">
        <header className="flex items-center justify-between gap-4">
          <h1 className="page-title">{t('memory.title')}</h1>
          <Button onClick={() => setCreating(true)}>
            <Plus />
            {t('memory.new')}
          </Button>
        </header>
        <p className="text-muted-foreground">{t('memory.help')}</p>
        {memories.isError && (
          <p role="alert" className="text-destructive">
            {errorMessage(memories.error)}
          </p>
        )}
        {memories.data?.length === 0 && <p className="text-muted-foreground">{t('memory.empty')}</p>}
        {memories.data && memories.data.length > 0 && (
          <FolderContents folder={intoFolders(memories.data)} label={t('memory.list')} />
        )}
      </main>
      {creating && <NewMemory close={() => setCreating(false)} />}
    </>
  )
}

function FolderContents({ folder, label }: { folder: Folder; label: string }) {
  return (
    <ul className="memory-folder" aria-label={label}>
      {folder.folders.map((inside) => (
        <li key={inside.path}>
          <details open>
            <summary className="memory-row">
              <ChevronRight className="turn" />
              <FolderIcon />
              <span className="name">{inside.name}</span>
            </summary>
            <FolderContents folder={inside} label={inside.name} />
          </details>
        </li>
      ))}
      {folder.files.map((file) => (
        <li key={file.path}>
          <FileRow file={file} />
        </li>
      ))}
    </ul>
  )
}

function FileRow({ file }: { file: DrawerFileSummary }) {
  return (
    <Link to="/memory/$" params={{ _splat: file.path }} search={true} className="memory-row" title={file.path}>
      <FileText />
      <span className="name">{nameOf(file.path)}</span>
      <time dateTime={file.updated_at}>{formatListDate(file.updated_at)}</time>
    </Link>
  )
}

function NewMemory({ close }: { close: () => void }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  async function create(path: string) {
    const memory = await createMemory(path)
    queryClient.setQueryData(memoryQuery(memory.path).queryKey, memory)
    void queryClient.invalidateQueries(memoriesQuery)
    await navigate({ to: '/memory/$', params: { _splat: memory.path }, search: true })
  }
  return <PathWindow title={t('memory.new')} action={t('memory.create')} save={create} close={close} />
}
