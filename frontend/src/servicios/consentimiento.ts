import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'

export type DocumentoConsentimiento = { version: string; terminos: string; privacidad: string }

export function useDocumentoConsentimiento(version?: string) {
  return useQuery({
    queryKey: ['terminos', version ?? null],
    queryFn: async () => (await api.get<{ documento: DocumentoConsentimiento | null }>('/publico/terminos', { params: { version } })).data.documento,
    retry: false,
  })
}

export async function aceptarDocumento(versionTerminos: string) {
  await api.post('/auth/consentimiento', { versionTerminos, aceptaPrivacidad: true })
}
