import { RdfDataFactory } from './data-factory.js';
import { describe, test } from 'vitest';
import { IToken, QuadContext } from '@faubulous/mentor-rdf-parsers';
import { QuadContextSerializer } from './quad-context-serializer.js';
import { TurtleSerializer } from './serializers/turtle-serializer.js';
import { AlphabeticalSortingStrategy } from './sorting/alphabetical-sorting-strategy.js';
import { _RDF } from './ontologies/index.js';

const prefixes = {
  ex: 'http://example.org/',
  rdf: _RDF,
  rdfs: 'http://www.w3.org/2000/01/rdf-schema#'
};

const serializer = new QuadContextSerializer(new TurtleSerializer());

const stableBenchOptions = {
  time: 2000,
  warmupTime: 500
};

/**
 * Timeout for a single benchmark test; must exceed the measuring and warmup time.
 */
const benchmarkTimeout = 30_000;

const syntheticToken: IToken = {
  image: '',
  startOffset: Infinity,
  endOffset: Infinity,
  startLine: Infinity,
  endLine: Infinity,
  startColumn: Infinity,
  endColumn: Infinity,
  tokenType: { name: 'SYNTHETIC' } as any,
  tokenTypeIdx: -1
} as IToken;

function createCommentToken(image: string): IToken {
  return {
    image,
    startOffset: Infinity,
    endOffset: Infinity,
    startLine: Infinity,
    endLine: Infinity,
    startColumn: Infinity,
    endColumn: Infinity,
    tokenType: { name: 'COMMENT' } as any,
    tokenTypeIdx: -1
  } as IToken;
}

function createContext(subjectIndex: number, predicateIndex: number, objectIndex: number): QuadContext {
  const subject = RdfDataFactory.namedNode(`http://example.org/S${subjectIndex}`);
  const predicate = RdfDataFactory.namedNode(`http://example.org/p${predicateIndex}`);
  const object = RdfDataFactory.namedNode(`http://example.org/O${objectIndex}`);
  const quad = RdfDataFactory.quad(subject, predicate, object);

  return {
    ...quad,
    subjectToken: syntheticToken,
    predicateToken: syntheticToken,
    objectToken: syntheticToken,
    leadingComments: [],
    trailingComment: undefined
  } as QuadContext;
}

function createDataset(subjects: number, predicatesPerSubject: number): QuadContext[] {
  const contexts: QuadContext[] = [];

  for (let s = 0; s < subjects; s++) {
    for (let p = 0; p < predicatesPerSubject; p++) {
      contexts.push(createContext(s, p, s * predicatesPerSubject + p));
    }
  }

  return contexts;
}

function createCommentHeavyDataset(subjects: number, predicatesPerSubject: number): QuadContext[] {
  const contexts: QuadContext[] = [];

  for (let s = 0; s < subjects; s++) {
    for (let p = 0; p < predicatesPerSubject; p++) {
      const ctx = createContext(s, p, s * predicatesPerSubject + p);
      ctx.leadingComments = [createCommentToken(`# lead:${s}:${p}`) as any];

      if (p % 2 === 0) {
        ctx.trailingComment = createCommentToken(`# tail:${s}:${p}`) as any;
      }

      contexts.push(ctx);
    }
  }

  return contexts;
}

const smallDataset = createDataset(200, 5);
const largeDataset = createDataset(2000, 6);
const commentHeavyDataset = createCommentHeavyDataset(1200, 6);
const alphabeticalSort = new AlphabeticalSortingStrategy();

/**
 * Registers a test that measures a single function with the stable benchmark options.
 * @param name The name of the benchmark.
 * @param fn The function to measure.
 */
function benchmark(name: string, fn: () => void): void {
  test(name, { timeout: benchmarkTimeout }, async ({ bench }) => {
    await bench(name, fn).run(stableBenchOptions);
  });
}

describe('StatementSerializer benchmark', () => {
  benchmark('serialize small dataset (1k statements, no sort)', () => {
    serializer.serialize(smallDataset, {
      prefixes,
      blankLinesBetweenSubjects: true
    });
  });

  benchmark('serialize large dataset (12k statements, no sort)', () => {
    serializer.serialize(largeDataset, {
      prefixes,
      blankLinesBetweenSubjects: true
    });
  });

  benchmark('serialize large dataset (12k statements, sort enabled)', () => {
    serializer.serialize(largeDataset, {
      prefixes,
      sortingStrategy: alphabeticalSort,
      blankLinesBetweenSubjects: true
    });
  });

  benchmark('serialize comment-heavy dataset (7.2k statements, no sort)', () => {
    serializer.serialize(commentHeavyDataset, {
      prefixes,
      sortingStrategy: alphabeticalSort,
      blankLinesBetweenSubjects: true
    });
  });

  benchmark('serialize comment-heavy dataset (7.2k statements, sort enabled)', () => {
    serializer.serialize(commentHeavyDataset, {
      prefixes,
      sortingStrategy: alphabeticalSort,
      blankLinesBetweenSubjects: true
    });
  });

  benchmark('serialize large dataset (12k statements, assumeSorted)', () => {
    serializer.serialize(largeDataset, {
      prefixes,
      sortingStrategy: alphabeticalSort,
      assumeSorted: true,
      blankLinesBetweenSubjects: true
    });
  });
});
