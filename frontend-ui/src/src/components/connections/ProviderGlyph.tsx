import type { ConnectionKind } from '../../api';
import { ProviderGlyph as Mark } from '../settings/ProviderGlyph';
import { providerMeta } from '../settings/providers';

export type ProviderGlyphKind = ConnectionKind | 'microsoft' | 'generic';

export function ProviderGlyph({ kind, size = 18, className }: { kind: ProviderGlyphKind; size?: number; className?: string }) {
  return <Mark id={providerMeta(kind).id} size={size} className={className} />;
}
