/**
 * Licence attribution for 5e reference content (Open5E / dnd5eapi).
 * SRD 5.1 and 5.2 are CC-BY-4.0 and require this notice; other Open5E
 * documents are third-party Open Game Content with their own licences.
 */

const CC_BY = 'https://creativecommons.org/licenses/by/4.0/legalcode'

const SRD_NOTICES: Record<string, { label: string; url: string }> = {
  'srd-2014': { label: 'System Reference Document 5.1 ("SRD 5.1")', url: 'https://dnd.wizards.com/resources/systems-reference-document' },
  'srd-2024': { label: 'System Reference Document 5.2 ("SRD 5.2")', url: 'https://www.dndbeyond.com/srd' },
}

function SrdNotice({ docKey }: { docKey: keyof typeof SRD_NOTICES }) {
  const n = SRD_NOTICES[docKey]
  return (
    <p>
      This work includes material taken from the {n.label} by Wizards of the Coast LLC, available at{' '}
      <a href={n.url} className="underline hover:text-gold" target="_blank" rel="noopener noreferrer">{n.url}</a>.
      It is licensed under the{' '}
      <a href={CC_BY} className="underline hover:text-gold" target="_blank" rel="noopener noreferrer">
        Creative Commons Attribution 4.0 International License
      </a>.
    </p>
  )
}

interface Props {
  /** Source document of a single entry; omit on list pages to show the general notice. */
  document?: { key: string; name: string } | null
}

export function ContentAttribution({ document }: Props) {
  const isSrd = document ? document.key in SRD_NOTICES : false
  return (
    <footer className="mt-10 pt-4 border-t border-gold/10 text-[11px] leading-relaxed text-parchment-muted/70 space-y-1.5">
      {document && <p className="text-parchment-muted">Source: {document.name}</p>}
      {(!document || document.key === 'srd-2014') && <SrdNotice docKey="srd-2014" />}
      {(!document || document.key === 'srd-2024') && <SrdNotice docKey="srd-2024" />}
      {(!document || !isSrd) && (
        <p>
          {document ? 'This entry is' : 'Other entries are'} third-party Open Game Content served by{' '}
          <a href="https://open5e.com" className="underline hover:text-gold" target="_blank" rel="noopener noreferrer">Open5E</a>
          {' '}under the publisher&apos;s licence. It is not Everloop canon.
        </p>
      )}
    </footer>
  )
}
