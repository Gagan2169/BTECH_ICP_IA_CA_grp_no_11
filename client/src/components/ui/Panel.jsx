/**
 * A tonal sheet. Sections are separated by space and surface, not by shadows.
 */
export const Panel = ({ as: Component = 'section', className = '', children, ...rest }) => (
  <Component className={`rounded-panel border border-rule bg-paper ${className}`} {...rest}>
    {children}
  </Component>
);

export default Panel;
