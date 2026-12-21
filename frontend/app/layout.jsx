import './globals.css';
import AppShell from '../components/AppShell';

export const metadata = {
  title: 'multi.design studio',
  description: 'multi.design studio — 專案管理',
};

export default function RootLayout({ children }) {
  return (
    <html lang="zh-TW">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Geist:wght@300;400;500;600;700&family=Noto+Sans+TC:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="app-blobs min-h-screen">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
