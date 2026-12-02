let selectedName = "";

export function resetModelSelection(): void {
  selectedName = "";
}

export function currentModelSelection(): string {
  return selectedName;
}

export function chooseModelSelection(name: string): string {
  selectedName = name;
  return selectedName;
}
