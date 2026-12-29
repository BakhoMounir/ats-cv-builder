import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { STORAGE_KEY } from '../model/storage';
import { FEEDBACK_UNLOCK_KEY } from '../services/feedbackService';

async function loadMohamedExample(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: /Load Example/i }));
  await user.click(screen.getByRole('menuitem', { name: /Mohamed Ahmed/i }));
}

async function clickExportPlainText(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: /Export CV/i }));
  await user.click(screen.getByRole('menuitem', { name: /Export Plain Text/i }));
}

describe('ATS CV Builder UI workflows', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem(FEEDBACK_UNLOCK_KEY, 'true');
  });

  it('keeps live preview accessible while writing and keeps feedback optional after CV completion', async () => {
    window.localStorage.clear();
    const user = userEvent.setup();
    render(<App />);

    expect(screen.queryByText(/This CV builder helped/i)).not.toBeInTheDocument();

    // Empty form cannot submit feedback yet
    await user.click(screen.getByRole('button', { name: /^Give Feedback$/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText(/Complete your CV first/i)).toBeInTheDocument();

    // Live preview is immediately visible without requiring feedback first
    await loadMohamedExample(user);
    const preview = screen.getByRole('article', { name: /CV live preview/i });
    expect(within(preview).getByRole('button', { name: 'Mohamed Ahmed' })).toBeInTheDocument();

    // Example draft cannot submit feedback until replaced with real student contact info
    await user.click(screen.getByRole('button', { name: /^Give Feedback$/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/Enter your own CV details first/i);

    // Replace example name and email with real student details -> optional feedback modal opens
    const nameInput = screen.getByLabelText(/Full name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Youssef Hassan');
    const emailInput = screen.getByLabelText(/Email/i);
    await user.clear(emailInput);
    await user.type(emailInput, 'youssef.hassan@sutech.edu.eg');

    await user.click(screen.getByRole('button', { name: /^Give Feedback$/i }));
    const dialog = screen.getByRole('dialog', { name: /Quick feedback|Share your feedback/i });
    await user.click(within(dialog).getByRole('button', { name: /Submit Feedback/i }));

    expect(within(preview).getByRole('button', { name: 'Youssef Hassan' })).toBeInTheDocument();
  });

  it('starts empty when no saved draft exists and blocks export with field-specific errors', async () => {
    const user = userEvent.setup();
    render(<App />);

    const nameInput = screen.getByLabelText(/Full name/i);
    expect(nameInput).toHaveValue('');

    await clickExportPlainText(user);
    expect(document.getElementById('contact-fullName-error')).toHaveTextContent(
      /Full name is required/i,
    );
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('loads the Mohamed Ahmed example from the dropdown, supports dark/light toggle, and saves only on explicit Save Draft', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Dark theme is default, and toggles to light mode
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    const themeBtn = screen.getByRole('button', { name: /Light Mode/i });
    await user.click(themeBtn);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');

    // Interpersonal skills input is not rendered
    expect(screen.queryByLabelText(/Interpersonal skills/i)).not.toBeInTheDocument();

    await loadMohamedExample(user);
    expect(screen.getByLabelText(/Full name/i)).toHaveValue('Mohamed Ahmed');
    expect(screen.getByText(/Example Draft Loaded/i)).toBeInTheDocument();

    // Not auto-saved until Save Draft is clicked
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();

    await user.click(screen.getByRole('button', { name: /Save Draft/i }));
    expect(window.localStorage.getItem(STORAGE_KEY)).not.toBeNull();

    // Clear Draft asks for confirmation on populated draft
    await user.click(screen.getByRole('button', { name: /Clear Draft/i }));
    const dialog = screen.getByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: /Clear Draft/i }));

    expect(screen.getByLabelText(/Full name/i)).toHaveValue('');
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('preserves manual Career Objective edits when unrelated fields change', async () => {
    const user = userEvent.setup();
    render(<App />);

    await loadMohamedExample(user);
    const objArea = screen.getByLabelText(/Career Objective paragraph/i);
    await user.clear(objArea);
    await user.type(objArea, 'Custom manual objective that must remain untouched.');

    const roleInput = screen.getByLabelText(/Target job title/i);
    await user.clear(roleInput);
    await user.type(roleInput, 'ML Engineer');

    expect(objArea).toHaveValue('Custom manual objective that must remain untouched.');
  });

  it('preserves bullet text and immediately revalidates when Experience priority changes in Custom mode', async () => {
    const user = userEvent.setup();
    render(<App />);

    await loadMohamedExample(user);
    await user.click(screen.getByRole('button', { name: /^Custom Mode$/i }));
    // Trigger validation state once
    await clickExportPlainText(user);

    // Example experience has 2 bullets and priority = supporting
    const prioritySelect = screen.getByLabelText(/Entry priority/i);
    expect(prioritySelect).toHaveValue('supporting');

    const firstBullet = document.getElementById('experience-0-bullet-0') as HTMLTextAreaElement;
    const originalText = firstBullet.value;

    // Switch to key (requires 3-5 bullets) -> keeps text and shows count error
    await user.selectOptions(prioritySelect, 'key');
    expect(firstBullet).toHaveValue(originalText);
    expect(document.getElementById('experience-0-error')).toHaveTextContent(
      /Requires 3–5 non-blank contribution bullets/i,
    );
  });

  it('supports keyboard-accessible bullet reordering with Move Up and Move Down', async () => {
    const user = userEvent.setup();
    render(<App />);

    await loadMohamedExample(user);
    const b1El = document.getElementById('experience-0-bullet-0') as HTMLTextAreaElement;
    const b2El = document.getElementById('experience-0-bullet-1') as HTMLTextAreaElement;
    const b1Before = b1El.value;
    const b2Before = b2El.value;

    const moveDownButtons = screen.getAllByRole('button', { name: /Move bullet 1 down/i });
    await user.click(moveDownButtons[0]);

    expect(document.getElementById('experience-0-bullet-0')).toHaveValue(b2Before);
    expect(document.getElementById('experience-0-bullet-1')).toHaveValue(b1Before);
  });

  it('jumps to and focuses the matching editor field when clicking an item in the live CV preview', async () => {
    const user = userEvent.setup();
    render(<App />);

    await loadMohamedExample(user);
    const preview = screen.getByRole('article', { name: /CV live preview/i });
    const nameTarget = within(preview).getByRole('button', { name: 'Mohamed Ahmed' });
    await user.click(nameTarget);

    await new Promise((r) => window.requestAnimationFrame(r));
    expect(document.activeElement?.id).toBe('contact-fullName');
  });

  it('adds a custom section and moves it up with arrow buttons in both editor and live preview', async () => {
    const user = userEvent.setup();
    render(<App />);

    await loadMohamedExample(user);
    await user.click(screen.getByRole('button', { name: /^Custom Mode$/i }));
    await user.click(screen.getByRole('button', { name: /\+ Add New Section/i }));

    const titleInput = screen.getByLabelText(/Section title/i);
    await user.type(titleInput, 'Publications');
    const headingInput = screen.getByLabelText(/Heading \/ Title/i);
    await user.type(headingInput, 'Dialectal Arabic MT Evaluation');

    const preview = screen.getByRole('article', { name: /CV live preview/i });
    const getHeadingOrder = () =>
      within(preview)
        .getAllByRole('heading', { level: 2 })
        .map((h) => h.textContent?.trim() ?? '');

    // Initially placed at the end (after Technical Skills)
    let order = getHeadingOrder();
    expect(order.indexOf('Publications')).toBeGreaterThan(order.indexOf('Technical Skills'));

    // Move section up past Languages, Extracurriculars, and Technical Skills
    const moveUpBtn = screen.getByRole('button', { name: /Move Publications section up/i });
    await user.click(moveUpBtn);
    await user.click(moveUpBtn);
    await user.click(moveUpBtn);

    order = getHeadingOrder();
    expect(order.indexOf('Publications')).toBeLessThan(order.indexOf('Technical Skills'));
  });
});
