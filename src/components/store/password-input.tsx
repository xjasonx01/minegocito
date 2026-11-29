'use client'

// Campo de contraseña con botón para mostrar/ocultar lo escrito (icono de
// ojo). Se comporta como un Input normal: empieza oculto y cada pulsación
// del ojo alterna entre "password" y "text". Reutilizable en todos los
// formularios que piden contraseñas (accesos, cambios de contraseña…).

import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { useLang } from '@/lib/lang-context'

type PasswordInputProps = Omit<React.ComponentProps<'input'>, 'type'>

export function PasswordInput({ className, ...props }: PasswordInputProps) {
  const { t } = useLang()
  const [visible, setVisible] = useState(false)
  const label = visible ? t('hidePassword') : t('showPassword')

  return (
    <div className="relative">
      <Input
        type={visible ? 'text' : 'password'}
        className={className ? `${className} pr-10` : 'pr-10'}
        {...props}
      />
      <button
        type="button"
        className="absolute inset-y-0 right-0 flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        onClick={() => setVisible((v) => !v)}
        aria-label={label}
        aria-pressed={visible}
        title={label}
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  )
}
