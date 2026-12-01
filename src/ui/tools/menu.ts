import type { ToolRegistry } from './registry.ts';

/** Collapsible menu with one switch per tool; follows the registry. */
export function createToolMenu(host: HTMLElement, registry: ToolRegistry): void {
  const menu = document.createElement('details');
  menu.className = 'tool-menu';
  const summary = document.createElement('summary');
  summary.textContent = 'Tools';
  summary.addEventListener('click', (event) => {
    if (event.detail > 0) summary.blur();
  });
  const list = document.createElement('div');
  list.className = 'tool-list';
  menu.append(summary, list);
  host.append(menu);

  const refresh = (): void => {
    list.replaceChildren(
      ...registry.list.map(({ id, name, shortcut }) => {
        const label = document.createElement('label');
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.checked = registry.isEnabled(id);
        box.addEventListener('change', () => registry.setEnabled(id, box.checked));
        label.append(box, shortcut ? `${name} (${shortcut.toUpperCase()})` : name);
        return label;
      }),
    );
    if (registry.list.length === 0) list.textContent = 'No tools yet';
  };
  registry.onChange(refresh);
  refresh();
}
