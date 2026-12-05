import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MetricTile } from '../MetricTile';

describe('MetricTile', () => {
  it('shows Not measured instead of an invented zero when evidence is missing', () => {
    render(<MetricTile label="Answer Accuracy" valuePct={null} evidenceLabel="n = 0" unavailableLabel="Not measured" />);
    expect(screen.getByText('Not measured')).not.toBeNull();
    expect(screen.queryByText('0%')).toBeNull();
  });
});
