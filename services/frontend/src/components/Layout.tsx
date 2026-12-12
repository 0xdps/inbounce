import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronRight, ClipboardList, LogOut } from 'lucide-react';
import { useAuth } from '../App';
import { LogoFull } from './Logo';
import { Button } from './ui/button';

export default function Layout({ children, formName }: { children: ReactNode; formName?: string }) {
  const { logout } = useAuth();

  return (
    <div className="min-h-screen md:grid md:grid-cols-[224px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r bg-card md:flex">
        <div className="flex h-16 items-center border-b px-6">
          <Link to="/apps" aria-label="Inbounce forms"><LogoFull /></Link>
        </div>
        <nav aria-label="Workspace" className="flex-1 px-4 pt-7">
          <p className="px-3 pb-3 text-xs font-medium text-muted-foreground">Workspace</p>
          <Button asChild variant="secondary" className="w-full justify-start">
            <Link to="/apps" aria-current={formName ? undefined : 'page'}><ClipboardList /> Forms</Link>
          </Button>
        </nav>
        <div className="space-y-1 border-t p-4">
          <Button asChild variant="ghost" className="w-full justify-start">
            <a href="https://www.inbounce.app/" target="_blank" rel="noreferrer"><ArrowUpRight /> Inbounce website</a>
          </Button>
          <Button variant="ghost" className="w-full justify-start" type="button" onClick={() => void logout()}>
            <LogOut /> Sign out
          </Button>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex h-16 min-w-0 items-center justify-between gap-3 border-b bg-card/95 px-4 backdrop-blur sm:px-7 md:px-9">
          <div className="flex min-w-0 items-center gap-3">
            <Link to="/apps" aria-label="Inbounce forms" className="shrink-0 md:hidden"><LogoFull size={26} /></Link>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
              <Link to="/apps" aria-current={formName ? undefined : 'page'} className="shrink-0 text-muted-foreground hover:text-foreground">Forms</Link>
              {formName && <><ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" /><span className="truncate font-medium" aria-current="page">{formName}</span></>}
            </nav>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden text-xs text-muted-foreground md:inline">Admin workspace</span>
            <Button type="button" variant="ghost" size="icon" aria-label="Sign out" className="md:hidden" onClick={() => void logout()}>
              <LogOut />
            </Button>
          </div>
        </header>
        <main id="main-content" className="mx-auto min-w-0 max-w-[1450px] px-4 py-7 sm:px-7 sm:py-9 md:px-9">
          {children}
        </main>
      </div>
    </div>
  );
}
