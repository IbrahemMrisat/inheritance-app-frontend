// Classifies relation strings the deterministic table could not resolve.
// Output is constrained to canonical IDs; the user is always told how their
// words were interpreted (RELATION_INTERPRETED_BY_AI flag).

import { HEIR_IDS, UNSUPPORTED, label } from '../../engine/heirs.js';

const IDS = [...HEIR_IDS, ...Object.keys(UNSUPPORTED), 'not_a_relative', 'unknown'];

export const relationClassificationPrompt = {
  name: 'relation_classification',
  build({ items }) {
    return {
      system: `You map Arabic (or other language) descriptions of a deceased person's relatives to canonical heir identifiers for an Islamic inheritance calculator.
Allowed identifiers and their Arabic meaning:
${IDS.filter(id => id !== 'unknown' && id !== 'not_a_relative').map(id => `${id} = ${label(id)}`).join('\n')}
Return "unknown" when the text could match several identifiers whose difference matters (for example a brother without full/paternal/maternal), and list those identifiers in "candidates". Never guess. Relationship is always relative to the DECEASED.`,
      user: JSON.stringify(items.map(i => ({ row: i.row, text: i.text }))),
      schemaName: 'relation_classification',
      schema: {
        type: 'object', additionalProperties: false, required: ['items'],
        properties: {
          items: {
            type: 'array',
            items: {
              type: 'object', additionalProperties: false, required: ['row', 'heir_id', 'candidates', 'confidence'],
              properties: {
                row: { type: 'integer' },
                heir_id: { type: 'string', enum: IDS },
                candidates: { type: 'array', items: { type: 'string', enum: IDS } },
                confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
              },
            },
          },
        },
      },
    };
  },
};
