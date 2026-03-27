export const fetchBookCover = async (title: string, author: string): Promise<string | null> => {
  try {
    const query = encodeURIComponent(`intitle:${title} inauthor:${author}`);
    const response = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${query}&maxResults=1`);
    const data = await response.json();
    
    if (data.items && data.items.length > 0) {
      const book = data.items[0];
      const thumbnail = book.volumeInfo.imageLinks?.thumbnail || book.volumeInfo.imageLinks?.smallThumbnail;
      if (thumbnail) {
        // Google Books thumbnails are often http, convert to https
        return thumbnail.replace('http://', 'https://');
      }
    }
    return null;
  } catch (error) {
    console.error("Error fetching cover:", error);
    return null;
  }
};

export interface BookDetails {
  title: string;
  author: string;
  totalPages: number;
  coverUrl: string | null;
}

export const fetchBookByIsbn = async (isbn: string): Promise<BookDetails | null> => {
  try {
    const response = await fetch(`https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}`);
    const data = await response.json();
    
    if (data.items && data.items.length > 0) {
      const book = data.items[0];
      const info = book.volumeInfo;
      const thumbnail = info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail;
      
      return {
        title: info.title || "Onbekende Titel",
        author: info.authors ? info.authors.join(', ') : "Onbekende Auteur",
        totalPages: info.pageCount || 300,
        coverUrl: thumbnail ? thumbnail.replace('http://', 'https://') : null
      };
    }
    return null;
  } catch (error) {
    console.error("Error fetching book by ISBN:", error);
    return null;
  }
};
