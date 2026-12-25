import { useId, type ComponentProps } from 'react'
import { Input } from './input'
import { Label } from './label'

type InputProps = Pick<ComponentProps<'input'>, 'autoComplete' | 'autoFocus' | 'value'>

export function PasswordField({
  label,
  help,
  invalid = false,
  onChange,
  ...input
}: InputProps & {
  label: string
  help?: string
  invalid?: boolean
  onChange: (value: string) => void
}) {
  const id = useId()
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        {...input}
        id={id}
        type="password"
        required
        className="h-11 px-3"
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={invalid}
        aria-describedby={help ? `${id}-help` : undefined}
      />
      {help && (
        <p id={`${id}-help`} className="text-sm break-keep text-muted-foreground">
          {help}
        </p>
      )}
    </div>
  )
}
