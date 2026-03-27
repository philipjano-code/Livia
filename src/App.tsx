import React, { useState, useEffect, useMemo } from 'react';
import { 
  Book, 
  Calendar, 
  CheckCircle2, 
  Image as ImageIcon, 
  LayoutDashboard, 
  Moon, 
  Plus, 
  Sun, 
  TrendingUp,
  Loader2,
  Trash2,
  GripVertical,
  Barcode,
  X
} from 'lucide-react';
import { motion, AnimatePresence, Reorder } from 'motion/react';
import { format, addDays, parseISO } from 'date-fns';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { fetchBookCover, fetchBookByIsbn } from './lib/bookApi';
import { Html5QrcodeScanner } from 'html5-qrcode';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface BookData {
  id: string;
  title: string;
  author: string;
  startDate: string;
  totalPages: number;
  pagesPerDay: number;
  currentPage: number;
  coverUrl?: string;
}

export default function App() {
  const [books, setBooks] = useState<BookData[]>(() => {
    const saved = localStorage.getItem('bookflow_books');
    return saved ? JSON.parse(saved) : [];
  });
  const [activeTab, setActiveTab] = useState<'details' | 'progress'>('details');
  const [isDarkMode, setIsDarkMode] = useState(() => {
    const saved = localStorage.getItem('bookflow_theme');
    return saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches);
  });
  const [isAdding, setIsAdding] = useState(false);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [selectedBookId, setSelectedBookId] = useState<string | null>(books.length > 0 ? books[0].id : null);
  
  type FilterType = 'all' | 'started' | 'not_started' | 'completed';
  const [filter, setFilter] = useState<FilterType>('all');

  // Form state
  const [newBook, setNewBook] = useState({
    title: '',
    author: '',
    startDate: format(new Date(), 'yyyy-MM-dd'),
    totalPages: 300,
    pagesPerDay: 20
  });

  useEffect(() => {
    localStorage.setItem('bookflow_books', JSON.stringify(books));
    if (books.length > 0 && !selectedBookId) {
      setSelectedBookId(books[0].id);
    }
  }, [books, selectedBookId]);

  useEffect(() => {
    localStorage.setItem('bookflow_theme', isDarkMode ? 'dark' : 'light');
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  const selectedBook = useMemo(() => 
    books.find(b => b.id === selectedBookId), 
    [books, selectedBookId]
  );

  const estimatedFinishDate = useMemo(() => {
    if (!selectedBook) return null;
    const remainingPages = selectedBook.totalPages - selectedBook.currentPage;
    if (remainingPages <= 0) return new Date();
    const daysToFinish = Math.ceil(remainingPages / selectedBook.pagesPerDay);
    return addDays(new Date(), daysToFinish);
  }, [selectedBook]);

  const progressPercentage = useMemo(() => {
    if (!selectedBook) return 0;
    return Math.min(100, Math.round((selectedBook.currentPage / selectedBook.totalPages) * 100));
  }, [selectedBook]);

  const filteredBooks = useMemo(() => {
    switch (filter) {
      case 'started':
        return books.filter(b => b.currentPage > 0 && b.currentPage < b.totalPages);
      case 'not_started':
        return books.filter(b => b.currentPage === 0);
      case 'completed':
        return books.filter(b => b.currentPage >= b.totalPages);
      default:
        return books;
    }
  }, [books, filter]);

  const stats = useMemo(() => {
    return {
      completed: books.filter(b => b.currentPage >= b.totalPages).length,
      reading: books.filter(b => b.currentPage > 0 && b.currentPage < b.totalPages).length,
      totalPagesRead: books.reduce((acc, b) => acc + b.currentPage, 0)
    };
  }, [books]);

  const handleAddBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsGenerating(true);
    
    const coverUrl = await fetchBookCover(newBook.title, newBook.author);
    
    const book: BookData = {
      id: crypto.randomUUID(),
      ...newBook,
      currentPage: 0,
      coverUrl: coverUrl || undefined
    };

    setBooks(prev => [...prev, book]);
    setSelectedBookId(book.id);
    setIsAdding(false);
    setIsGenerating(false);
    setNewBook({
      title: '',
      author: '',
      startDate: format(new Date(), 'yyyy-MM-dd'),
      totalPages: 300,
      pagesPerDay: 20
    });
  };

  const handleScanSuccess = async (decodedText: string) => {
    setIsScanning(false);
    setIsGenerating(true);
    const details = await fetchBookByIsbn(decodedText);
    if (details) {
      setNewBook(prev => ({
        ...prev,
        title: details.title,
        author: details.author,
        totalPages: details.totalPages
      }));
    }
    setIsGenerating(false);
  };

  useEffect(() => {
    if (isScanning) {
      const scanner = new Html5QrcodeScanner(
        "reader",
        { fps: 10, qrbox: { width: 250, height: 150 } },
        /* verbose= */ false
      );
      scanner.render(handleScanSuccess, () => {
        // Ignore scan errors
      });

      return () => {
        scanner.clear().catch(error => {
          console.error("Failed to clear scanner", error);
        });
      };
    }
  }, [isScanning]);

  const updateProgress = (page: number) => {
    if (!selectedBookId) return;
    setBooks(prev => prev.map(b => 
      b.id === selectedBookId ? { ...b, currentPage: Math.min(b.totalPages, Math.max(0, page)) } : b
    ));
  };

  const updateGoal = (goal: number) => {
    if (!selectedBookId) return;
    setBooks(prev => prev.map(b => 
      b.id === selectedBookId ? { ...b, pagesPerDay: Math.max(1, goal) } : b
    ));
  };

  const deleteBook = (id: string) => {
    setBooks(prev => prev.filter(b => b.id !== id));
    if (selectedBookId === id) {
      setSelectedBookId(books.find(b => b.id !== id)?.id || null);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)] selection:bg-primary selection:text-primary-foreground">
      {/* Header */}
      <header className="sticky top-0 z-10 border-b border-[var(--border)] bg-[var(--background)]/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-lg items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Book size={18} />
            </div>
            <h1 className="text-xl font-bold tracking-tight">BookFlow</h1>
          </div>
          <button 
            onClick={() => setIsDarkMode(!isDarkMode)}
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[var(--muted)] transition-colors"
          >
            {isDarkMode ? <Sun size={20} /> : <Moon size={20} />}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-lg px-6 pb-24 pt-8">
        {books.length === 0 && !isAdding ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="mb-4 rounded-full bg-[var(--muted)] p-6">
              <Book size={48} className="text-[var(--muted-foreground)]" />
            </div>
            <h2 className="mb-2 text-xl font-semibold">Nog geen boeken</h2>
            <p className="mb-6 text-[var(--muted-foreground)]">Begin je leesreis door je eerste boek toe te voegen.</p>
            <button
              onClick={() => setIsAdding(true)}
              className="rounded-full bg-primary px-8 py-3 font-semibold text-primary-foreground shadow-xl transition-transform hover:scale-105 active:scale-95"
            >
              Boek Toevoegen
            </button>
          </div>
        ) : (
          <>
            {/* Tabs */}
            <div className="mb-8 flex rounded-2xl bg-[var(--muted)] p-1">
              <button
                onClick={() => setActiveTab('details')}
                className={cn(
                  "flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-medium transition-all",
                  activeTab === 'details' ? "bg-[var(--card)] shadow-sm" : "text-[var(--muted-foreground)]"
                )}
              >
                <LayoutDashboard size={16} />
                Boeken
              </button>
              <button
                onClick={() => setActiveTab('progress')}
                className={cn(
                  "flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-medium transition-all",
                  activeTab === 'progress' ? "bg-[var(--card)] shadow-sm" : "text-[var(--muted-foreground)]"
                )}
              >
                <TrendingUp size={16} />
                Progressie
              </button>
            </div>

            <AnimatePresence mode="wait">
              {activeTab === 'details' ? (
                <motion.div
                  key="details"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-6"
                >
                  {/* Filter Chips */}
                  <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2 mb-4">
                    {[
                      { id: 'all', label: 'Alle' },
                      { id: 'started', label: 'Bezig' },
                      { id: 'not_started', label: 'Niet gestart' },
                      { id: 'completed', label: 'Voltooid' }
                    ].map((f) => (
                      <button
                        key={f.id}
                        onClick={() => setFilter(f.id as FilterType)}
                        className={cn(
                          "whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-medium transition-all",
                          filter === f.id 
                            ? "bg-primary text-primary-foreground shadow-sm" 
                            : "bg-[var(--muted)] text-[var(--muted-foreground)] hover:bg-[var(--border)]"
                        )}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {/* Books List */}
                  {filteredBooks.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-center opacity-60">
                      <Book size={32} className="mb-2" />
                      <p className="text-sm">Geen boeken gevonden voor deze filter.</p>
                    </div>
                  ) : (
                    <Reorder.Group 
                      axis="y" 
                      values={filteredBooks} 
                      onReorder={(newOrder) => {
                        if (filter === 'all') {
                          setBooks(newOrder);
                        }
                      }}
                      className="space-y-4"
                    >
                      {filteredBooks.map(book => (
                        <Reorder.Item 
                          key={book.id}
                          value={book}
                          dragListener={filter === 'all'}
                          className={cn(
                            "flex flex-col p-3 rounded-2xl border transition-all cursor-pointer",
                            selectedBookId === book.id 
                              ? "bg-[var(--card)] border-primary shadow-md ring-1 ring-primary/20" 
                              : "bg-[var(--card)] border-[var(--border)] opacity-80 hover:opacity-100"
                          )}
                          onClick={() => setSelectedBookId(book.id)}
                        >
                          <div className="flex gap-4">
                            {/* Drag Handle */}
                            {filter === 'all' && (
                              <div className="flex items-center text-[var(--muted-foreground)] opacity-40 hover:opacity-100 cursor-grab active:cursor-grabbing">
                                <GripVertical size={16} />
                              </div>
                            )}

                          {/* Small Cover */}
                          <div className="h-20 w-14 flex-shrink-0 overflow-hidden rounded-lg bg-[var(--muted)]">
                            {book.coverUrl ? (
                              <img 
                                src={book.coverUrl} 
                                alt={book.title} 
                                className="h-full w-full object-cover" 
                                referrerPolicy="no-referrer" 
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[var(--muted-foreground)]">
                                <ImageIcon size={16} strokeWidth={1} />
                              </div>
                            )}
                          </div>
                          
                          {/* Info */}
                          <div className="flex flex-1 flex-col justify-center min-w-0">
                            <h3 className="truncate text-sm font-bold leading-tight">{book.title}</h3>
                            <p className="truncate text-xs text-[var(--muted-foreground)]">by {book.author}</p>
                            
                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-medium text-[var(--muted-foreground)] uppercase tracking-wider">
                              <span className="flex items-center gap-1">
                                <Book size={10} />
                                {book.totalPages} pages
                              </span>
                              <span className="flex items-center gap-1">
                                <Calendar size={10} />
                                {format(parseISO(book.startDate), 'MMM d')}
                              </span>
                            </div>

                            {selectedBookId === book.id && (
                               <div className="mt-3 pt-3 border-t border-[var(--border)] flex items-center justify-between gap-4">
                                  <div className="flex items-center gap-2">
                                    <span className="text-[9px] font-bold uppercase text-[var(--muted-foreground)]">Daily Goal:</span>
                                    <input
                                      type="number"
                                      min="1"
                                      value={book.pagesPerDay}
                                      onClick={(e) => e.stopPropagation()}
                                      onChange={(e) => updateGoal(parseInt(e.target.value) || 1)}
                                      className="w-10 bg-[var(--muted)] px-1.5 py-0.5 text-xs font-bold rounded focus:outline-none focus:ring-1 focus:ring-primary/30"
                                    />
                                  </div>
                                  <button 
                                    onClick={(e) => { e.stopPropagation(); setIsDeleting(book.id); }}
                                    className="text-red-500 hover:text-red-600 p-1 transition-colors"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                               </div>
                            )}
                          </div>
                        </div>

                        {/* Progress Bar */}
                        <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-[var(--muted)]">
                          <div 
                            className="h-full bg-[#f97316] transition-all duration-500" 
                            style={{ width: `${Math.min(100, Math.max(0, (book.currentPage / book.totalPages) * 100))}%` }}
                          />
                        </div>
                      </Reorder.Item>
                    ))}
                  </Reorder.Group>
                )}

                  {/* Estimated Finish for Selected Book */}
                  {selectedBook && (
                    <motion.div 
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="rounded-3xl bg-primary p-6 text-primary-foreground shadow-xl"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <h2 className="truncate text-lg font-bold mb-2 leading-tight">{selectedBook.title}</h2>
                          <p className="text-[10px] font-medium opacity-70 uppercase tracking-wider">Verwachte Einddatum</p>
                          <h3 className="text-2xl font-bold">
                            {estimatedFinishDate && format(estimatedFinishDate, 'MMMM d, yyyy')}
                          </h3>
                        </div>
                        <div className="flex-shrink-0 rounded-full bg-white/20 p-2.5">
                          <CheckCircle2 size={20} />
                        </div>
                      </div>
                      <p className="mt-3 text-xs opacity-80">
                        Op basis van {selectedBook.totalPages - selectedBook.currentPage} resterende pagina's en {selectedBook.pagesPerDay} pagina's per dag.
                      </p>
                    </motion.div>
                  )}
                </motion.div>
              ) : (
                <motion.div
                  key="progress"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-8"
                >
                  {/* Estimated Finish Date */}
                  {selectedBook && (
                    <motion.div 
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="rounded-3xl bg-primary p-6 text-primary-foreground shadow-xl"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <h2 className="truncate text-lg font-bold mb-2 leading-tight">{selectedBook.title}</h2>
                          <p className="text-[10px] font-medium opacity-70 uppercase tracking-wider">Verwachte Einddatum</p>
                          <h3 className="text-2xl font-bold">
                            {estimatedFinishDate && format(estimatedFinishDate, 'MMMM d, yyyy')}
                          </h3>
                        </div>
                        <div className="flex-shrink-0 rounded-full bg-white/20 p-2.5">
                          <CheckCircle2 size={20} />
                        </div>
                      </div>
                      <p className="mt-3 text-xs opacity-80">
                        Op basis van {selectedBook.totalPages - selectedBook.currentPage} resterende pagina's en {selectedBook.pagesPerDay} pagina's per dag.
                      </p>
                    </motion.div>
                  )}

                  {/* Progress Input */}
                  <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-8 shadow-sm">
                    <div className="mb-6 flex items-center justify-between">
                      <h3 className="text-lg font-bold">Huidige Progressie</h3>
                      <span className="text-2xl font-bold text-[#f97316]">{progressPercentage}%</span>
                    </div>
                    
                    <div className="mb-8 h-1 w-full overflow-hidden rounded-full bg-[var(--muted)]">
                      <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: `${progressPercentage}%` }}
                        className="h-full bg-[#f97316]"
                      />
                    </div>

                    <div className="space-y-4">
                      <label className="block text-sm font-medium text-[var(--muted-foreground)]">
                        pagina
                      </label>
                      <div className="flex items-center gap-4">
                        <input
                          type="number"
                          value={selectedBook?.currentPage}
                          onChange={(e) => updateProgress(parseInt(e.target.value) || 0)}
                          className="flex-1 min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--muted)] px-4 py-4 text-xl font-bold focus:outline-none focus:ring-2 focus:ring-primary"
                        />
                        <span className="text-lg font-medium text-[var(--muted-foreground)] whitespace-nowrap">
                          / {selectedBook?.totalPages}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Statistieken Card */}
                  <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-8 shadow-sm">
                    <h3 className="mb-6 text-lg font-bold">Statistieken</h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="rounded-2xl bg-[var(--muted)] p-4 text-center">
                        <p className="text-3xl font-bold text-primary">{stats.completed}</p>
                        <p className="mt-1 text-xs font-medium text-[var(--muted-foreground)] uppercase tracking-wider">Voltooide Boeken</p>
                      </div>
                      <div className="rounded-2xl bg-[var(--muted)] p-4 text-center">
                        <p className="text-3xl font-bold text-[#f97316]">{stats.reading}</p>
                        <p className="mt-1 text-xs font-medium text-[var(--muted-foreground)] uppercase tracking-wider">Momenteel aan het lezen</p>
                      </div>
                      <div className="col-span-2 rounded-2xl bg-[var(--muted)] p-4 text-center">
                        <p className="text-3xl font-bold text-primary">{stats.totalPagesRead}</p>
                        <p className="mt-1 text-xs font-medium text-[var(--muted-foreground)] uppercase tracking-wider">Totaal aantal gelezen pagina's</p>
                      </div>
                    </div>
                  </div>

                  <button 
                    onClick={() => setActiveTab('details')}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-sm font-medium text-primary hover:bg-[var(--muted)] transition-colors"
                  >
                    <LayoutDashboard size={16} />
                    Terug naar Boeken
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}
      </main>

      {/* Add Book Modal */}
      <AnimatePresence>
        {isAdding && (
          <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !isGenerating && setIsAdding(false)}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto no-scrollbar rounded-t-[2.5rem] bg-[var(--background)] p-8 shadow-2xl sm:rounded-[2.5rem]"
            >
              <div className="mb-8 flex items-center justify-between">
                <h2 className="text-2xl font-bold">Nieuw Boek Toevoegen</h2>
                <button
                  onClick={() => setIsScanning(true)}
                  className="flex items-center gap-2 rounded-full bg-primary/10 px-4 py-2 text-sm font-bold text-primary transition-all hover:bg-primary/20"
                >
                  <Barcode size={18} />
                  Scan Barcode
                </button>
              </div>

              {isScanning && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-6 backdrop-blur-sm">
                  <div className="relative w-full max-w-md overflow-hidden rounded-3xl bg-[var(--card)] p-4 shadow-2xl">
                    <div className="mb-4 flex items-center justify-between">
                      <h3 className="text-lg font-bold">Scan ISBN Barcode</h3>
                      <button 
                        onClick={() => setIsScanning(false)}
                        className="rounded-full bg-[var(--muted)] p-2 text-[var(--muted-foreground)] hover:bg-[var(--border)]"
                      >
                        <X size={20} />
                      </button>
                    </div>
                    <div id="reader" className="overflow-hidden rounded-2xl bg-black"></div>
                    <p className="mt-4 text-center text-sm text-[var(--muted-foreground)]">
                      Plaats de barcode van het boek in het kader om te scannen.
                    </p>
                  </div>
                </div>
              )}

              <form onSubmit={handleAddBook} className="space-y-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-[var(--muted-foreground)]">Boektitel</label>
                    <input
                      required
                      type="text"
                      placeholder="bijv. De Middernachtbibliotheek"
                      value={newBook.title}
                      onChange={e => setNewBook(prev => ({ ...prev, title: e.target.value }))}
                      className="w-full rounded-2xl border border-[var(--border)] bg-[var(--muted)] px-6 py-4 text-lg font-medium focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-[var(--muted-foreground)]">Auteur</label>
                    <input
                      required
                      type="text"
                      placeholder="bijv. Matt Haig"
                      value={newBook.author}
                      onChange={e => setNewBook(prev => ({ ...prev, author: e.target.value }))}
                      className="w-full rounded-2xl border border-[var(--border)] bg-[var(--muted)] px-6 py-4 text-lg font-medium focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                  </div>
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-[var(--muted-foreground)]">Startdatum</label>
                    <input
                      required
                      type="date"
                      value={newBook.startDate}
                      onChange={e => setNewBook(prev => ({ ...prev, startDate: e.target.value }))}
                      className="w-full rounded-2xl border border-[var(--border)] bg-[var(--muted)] px-6 py-4 text-lg font-medium focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-[var(--muted-foreground)]">Totaal Pagina's</label>
                    <input
                      required
                      type="number"
                      value={newBook.totalPages}
                      onChange={e => setNewBook(prev => ({ ...prev, totalPages: parseInt(e.target.value) || 0 }))}
                      className="w-full rounded-2xl border border-[var(--border)] bg-[var(--muted)] px-6 py-4 text-lg font-medium focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-[var(--muted-foreground)]">Dagelijks Doel (Pagina's)</label>
                  <input
                    required
                    type="number"
                    value={newBook.pagesPerDay}
                    onChange={e => setNewBook(prev => ({ ...prev, pagesPerDay: parseInt(e.target.value) || 0 }))}
                    className="w-full rounded-2xl border border-[var(--border)] bg-[var(--muted)] px-6 py-4 text-lg font-medium focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>

                <div className="flex flex-col gap-3 pt-4">
                  <button
                    disabled={isGenerating}
                    type="submit"
                    className="flex w-full items-center justify-center gap-3 rounded-full bg-primary py-5 text-lg font-bold text-primary-foreground shadow-xl transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50"
                  >
                    {isGenerating ? (
                      <>
                        <Loader2 className="animate-spin" size={20} />
                        Cover zoeken...
                      </>
                    ) : (
                      'Boek Toevoegen'
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={() => setIsAdding(false)}
                    className="w-full rounded-full bg-[var(--muted)] py-5 text-lg font-bold text-[var(--foreground)] transition-all hover:bg-[var(--border)] active:scale-[0.98] disabled:opacity-50"
                  >
                    Annuleren
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {isDeleting && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsDeleting(null)}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-sm rounded-[2rem] bg-[var(--background)] p-8 shadow-2xl"
            >
              <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400 mx-auto">
                <Trash2 size={32} />
              </div>
              <h2 className="mb-2 text-center text-xl font-bold">Boek Verwijderen?</h2>
              <p className="mb-8 text-center text-[var(--muted-foreground)]">
                Weet je zeker dat je <span className="font-semibold text-[var(--foreground)]">"{books.find(b => b.id === isDeleting)?.title}"</span> wilt verwijderen? Deze actie kan niet ongedaan worden gemaakt.
              </p>
              <div className="flex flex-col gap-3">
                <button
                  onClick={() => {
                    deleteBook(isDeleting);
                    setIsDeleting(null);
                  }}
                  className="w-full rounded-2xl bg-red-500 py-4 font-bold text-white shadow-lg transition-all hover:bg-red-600 active:scale-[0.98]"
                >
                  Boek Verwijderen
                </button>
                <button
                  onClick={() => setIsDeleting(null)}
                  className="w-full rounded-2xl bg-[var(--muted)] py-4 font-bold text-[var(--foreground)] transition-all hover:bg-[var(--border)] active:scale-[0.98]"
                >
                  Annuleren
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Floating Action Button */}
      <button
        onClick={() => setIsAdding(true)}
        className="fixed bottom-8 right-8 z-40 flex h-16 w-16 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-2xl transition-all hover:scale-110 active:scale-95"
        aria-label="Add New Book"
      >
        <Plus size={32} />
      </button>

      <style>{`
        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .no-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}</style>
    </div>
  );
}
