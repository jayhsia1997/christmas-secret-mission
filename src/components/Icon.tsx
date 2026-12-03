type Props = {
  /** Material Symbols ligature name. Add new names to the `icon_names` list in index.html. */
  name: string;
  className?: string;
};

export function Icon({ name, className }: Props) {
  return (
    <span
      className={className ? `material-symbols-outlined ${className}` : "material-symbols-outlined"}
      aria-hidden="true"
    >
      {name}
    </span>
  );
}
