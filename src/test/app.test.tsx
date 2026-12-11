import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from '@/App';

describe('FinTrack App Integration', () => {
  it('enters offline local workspace, creates a transaction, and creates a budget', async () => {
    const user = userEvent.setup();
    render(<App />);

    const offlineBtn = await screen.findByRole('button', {
      name: /Use Offline Local Workspace/i,
    });
    await user.click(offlineBtn);

    expect(await screen.findByText(/Financial Overview/i)).toBeInTheDocument();

    const addBtn = await screen.findByRole('button', { name: /^Add Transaction$/i });
    await user.click(addBtn);

    const amountInput = await screen.findByLabelText(/Amount/i);
    const titleInput = await screen.findByLabelText(/Title/i);

    await user.type(amountInput, '85.50');
    await user.type(titleInput, 'Weekly Groceries');

    const saveBtn = screen.getByRole('button', { name: /^Save Transaction$/i });
    await user.click(saveBtn);

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByText('Weekly Groceries')).toBeInTheDocument();
    });

    // Navigate to Budgets page and create an overall monthly budget
    const budgetLinks = await screen.findAllByRole('link', { name: /^Budgets$/i });
    await user.click(budgetLinks[0]);

    expect(await screen.findByText(/Budget Management/i)).toBeInTheDocument();

    const limitInput = await screen.findByLabelText(/Limit Amount/i);
    await user.type(limitInput, '500');

    const saveBudgetBtn = screen.getByRole('button', { name: /^Save Budget$/i });
    await user.click(saveBudgetBtn);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Overall Monthly Budget/i })
      ).toBeInTheDocument();
    });
  });
});
