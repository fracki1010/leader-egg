import { describe, expect, it } from 'vitest';
import { buildSystemPrompt } from '../modules/agent/service.js';
import { toProviderTools } from '../modules/agent/tools.js';

describe('assistant resolves customers by name', () => {
  it('tells the model to look up a named customer with find_customers before asking for an ID', () => {
    const prompt = buildSystemPrompt(new Date('2026-12-01T15:00:00Z'));

    expect(prompt).toContain('buscalo PRIMERO con find_customers');
    expect(prompt).toContain('Nunca le pidas al usuario el ID de un cliente');
  });

  it('prepare_order explains that a customer name must be resolved with find_customers', () => {
    const prepareOrder = toProviderTools().find((tool) => tool.function.name === 'prepare_order');
    const customerId = (
      prepareOrder?.function.parameters as { properties: { customerId: { description: string } } }
    ).properties.customerId;

    expect(customerId.description).toContain('find_customers');
    expect(customerId.description).toContain('no le pidas el ID');
  });
});
