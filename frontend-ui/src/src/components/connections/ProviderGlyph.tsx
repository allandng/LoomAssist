// Connection surfaces name providers by connection kind. The marks themselves
// live in settings/ProviderGlyph, so sign-in, settings, the provider picker and
// the source badge all draw the same set.

import type { ConnectionKind } from '../../api';
import { ProviderGlyph as Mark } from '../settings/ProviderGlyph';
import { providerMeta } from '../settings/providers';

export type ProviderGlyphKind = ConnectionKind | 'microsoft' | 'generic';

export function ProviderGlyph({ kind, size = 18, className }: { kind: ProviderGlyphKind; size?: number; className?: string }) {
  return <Mark id={providerMeta(kind).id} size={size} className={className} />;
}
