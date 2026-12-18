export function Footer() {
  return (
    <footer className="bg-background border-t border-sidebar-border">
      {/* The Shadboard (MIT) credit stays in LICENSE, not on every page */}
      <div className="container flex justify-between items-center p-4 md:px-6">
        <p className="text-xs text-muted-foreground">
          © {new Date().getFullYear()} VG Connect · V.G. Global
        </p>
      </div>
    </footer>
  )
}
