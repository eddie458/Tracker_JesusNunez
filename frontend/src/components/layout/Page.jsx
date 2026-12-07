// A page's parts: the band across the top in the palette's colour, holding the title, actions,
// filters and headline figures, then the body, whose sections sit on panels (the panel class). The first panel
// overlaps the band. Pages render these inside the Shell; index.css sets their widths and spacing.

export function PageBand({ className = '', children }) {
  return (
    <div className="page-band">
      <div className={`page-width ${className}`}>{children}</div>
    </div>
  );
}

// Other props, such as a tab panel's role and ids, go on the body's element.
export function PageBody({ className = '', children, ...props }) {
  return <div {...props} className={`page-width page-body ${className}`}>{children}</div>;
}
