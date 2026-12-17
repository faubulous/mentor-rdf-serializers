import { SerializationResult } from "../serialization-result.js";
import { SerializationOptions } from "../serialization-options.js";

/**
 * Interface for SPARQL formatters.
 */
export interface ISparqlFormatter {
    /**
     * Formats a SPARQL query string.
     */
    formatFromText(query: string, options?: SerializationOptions): SerializationResult;

    /**
     * Formats SPARQL from parsed tokens.
     */
    formatFromTokens(tokens: unknown[], options?: SerializationOptions): SerializationResult;
}