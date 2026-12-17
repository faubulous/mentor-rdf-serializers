import type { Quad } from '@rdfjs/types';
import type { Rdf12Quad } from '../utilities/types.js';
import { RDF } from '../ontologies/index.js';
import { QuadSortingStrategy } from '../quad-sorting-strategy.js';
import { getTermSortKey } from './term-sort-key.js';

export interface TypeSortingStrategyConfig {
    /**
     * Where to place resources without rdf:type
     */
    unmatchedPosition?: 'start' | 'end';

    /**
     * How to sort within each type group.
     */
    secondarySort?: 'alphabetical' | 'none';
}

/**
 * Groups quads by rdf:type, then sorts alphabetically within each type.
 */
export class TypeSortingStrategy implements QuadSortingStrategy {
    private readonly unmatchedPosition: 'start' | 'end';

    private readonly secondarySort: 'alphabetical' | 'none';

    private readonly typeIndex = new Map<string, string>();

    constructor(config: TypeSortingStrategyConfig = {}) {
        this.unmatchedPosition = config.unmatchedPosition ?? 'end';
        this.secondarySort = config.secondarySort ?? 'alphabetical';
    }

    prepare(quads: Array<Quad | Rdf12Quad>): void {
        this.typeIndex.clear();

        for (const q of quads) {
            if (q.predicate.value === RDF.type && q.object.termType === 'NamedNode') {
                const subject = getTermSortKey(q.subject);
                const typeIri = q.object.value;

                this.typeIndex.set(subject, typeIri);
            }
        }
    }

    compare(a: Quad | Rdf12Quad, b: Quad | Rdf12Quad): number {
        const subjectA = getTermSortKey(a.subject);
        const subjectB = getTermSortKey(b.subject);

        const typeA = this.typeIndex.get(subjectA);
        const typeB = this.typeIndex.get(subjectB);

        const hasTypeA = typeA !== undefined;
        const hasTypeB = typeB !== undefined;

        if (!hasTypeA && hasTypeB) {
            return this.unmatchedPosition === 'start' ? -1 : 1;
        }

        if (hasTypeA && !hasTypeB) {
            return this.unmatchedPosition === 'start' ? 1 : -1;
        }

        if (hasTypeA && hasTypeB) {
            const typeCompare = typeA.localeCompare(typeB);

            if (typeCompare !== 0) {
                return typeCompare;
            }
        }

        if (this.secondarySort === 'alphabetical') {
            return subjectA.localeCompare(subjectB)
                || getTermSortKey(a.predicate).localeCompare(getTermSortKey(b.predicate))
                || getTermSortKey(a.object).localeCompare(getTermSortKey(b.object));
        }

        return 0;
    }
}
