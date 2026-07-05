// Filter Functionality
const filterTabs = document.querySelectorAll('.tab');
const blogCards = document.querySelectorAll('.blog-card');
const searchInput = document.getElementById('searchInput');

const PAGE_STORAGE_KEY = 'bgRemoverBlogCurrentPage';
const SCROLL_STORAGE_KEY = 'bgRemoverBlogScrollY';

const pageBtns = document.querySelectorAll('.page-btn');
const prevBtn = document.querySelector('.prev-btn');
const nextBtn = document.querySelector('.next-btn');

let currentPage = 1;
const postsPerPage = 9;
const totalPosts = blogCards.length;
const maxPage = Math.ceil(totalPosts / postsPerPage);

function clampPage(page) {
    const parsed = parseInt(page, 10);
    if (isNaN(parsed)) return 1;
    return Math.min(Math.max(parsed, 1), maxPage || 1);
}

function getPageFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const page = parseInt(params.get('page'), 10);

    if (!isNaN(page) && page >= 1 && page <= maxPage) {
        return page;
    }

    return null;
}

function saveBlogListState() {
    try {
        sessionStorage.setItem(PAGE_STORAGE_KEY, String(currentPage));
        sessionStorage.setItem(SCROLL_STORAGE_KEY, String(window.scrollY || 0));
    } catch (error) {
        console.warn('Could not save blog page state:', error);
    }
}

function getSavedPage() {
    try {
        const savedPage = parseInt(sessionStorage.getItem(PAGE_STORAGE_KEY), 10);

        if (!isNaN(savedPage) && savedPage >= 1 && savedPage <= maxPage) {
            return savedPage;
        }
    } catch (error) {
        console.warn('Could not read saved blog page:', error);
    }

    return null;
}

function getSavedScrollY() {
    try {
        const savedScrollY = parseInt(sessionStorage.getItem(SCROLL_STORAGE_KEY), 10);

        if (!isNaN(savedScrollY) && savedScrollY >= 0) {
            return savedScrollY;
        }
    } catch (error) {
        console.warn('Could not read saved scroll position:', error);
    }

    return null;
}

function shouldRestoreSavedState() {
    const navigationEntries = performance.getEntriesByType
        ? performance.getEntriesByType('navigation')
        : [];

    const navigationType = navigationEntries.length ? navigationEntries[0].type : '';
    const cameFromBlogPost = document.referrer && document.referrer.includes('blog-post');

    return navigationType === 'back_forward' || cameFromBlogPost;
}

function updateUrlPage(page, pushState = false) {
    const url = new URL(window.location.href);

    if (page > 1) {
        url.searchParams.set('page', String(page));
    } else {
        url.searchParams.delete('page');
    }

    const state = { blogPage: page };

    if (pushState) {
        history.pushState(state, '', url);
    } else {
        history.replaceState(state, '', url);
    }
}

function getInitialPage() {
    const urlPage = getPageFromUrl();

    if (urlPage) {
        return urlPage;
    }

    const savedPage = getSavedPage();

    if (savedPage && shouldRestoreSavedState()) {
        return savedPage;
    }

    return 1;
}

// Filter by category
function filterPosts(category) {
    blogCards.forEach(card => {
        const cardCategory = card.getAttribute('data-category');
        
        if (category === 'all' || cardCategory === category) {
            card.style.display = 'block';
            setTimeout(() => {
                card.style.opacity = '1';
                card.style.transform = 'scale(1)';
            }, 10);
        } else {
            card.style.opacity = '0';
            card.style.transform = 'scale(0.8)';
            setTimeout(() => {
                card.style.display = 'none';
            }, 300);
        }
    });
}

// Add transition styles
blogCards.forEach(card => {
    card.style.transition = 'all 0.3s ease';
    card.style.opacity = '1';
});

// Tab click event
filterTabs.forEach(tab => {
    tab.addEventListener('click', () => {
        filterTabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        
        const category = tab.getAttribute('data-filter');
        filterPosts(category);
    });
});

// Search functionality
if (searchInput) {
    searchInput.addEventListener('input', (e) => {
        const searchTerm = e.target.value.toLowerCase();
        
        blogCards.forEach(card => {
            const title = card.querySelector('h2').textContent.toLowerCase();
            const description = card.querySelector('p').textContent.toLowerCase();
            
            if (title.includes(searchTerm) || description.includes(searchTerm)) {
                card.style.display = 'block';
                card.style.opacity = '1';
            } else {
                card.style.opacity = '0';
                setTimeout(() => {
                    if (!title.includes(searchTerm) && !description.includes(searchTerm)) {
                        card.style.display = 'none';
                    }
                }, 300);
            }
        });
    });
}

function showPage(page, options = {}) {
    const {
        updateUrl = true,
        pushState = false,
        scrollToGrid = false,
        restoreScroll = false
    } = options;

    const safePage = clampPage(page);
    const start = (safePage - 1) * postsPerPage;
    const end = start + postsPerPage;
    
    blogCards.forEach((card, index) => {
        if (index >= start && index < end) {
            card.style.display = 'block';
            setTimeout(() => {
                card.style.opacity = '1';
                card.style.transform = 'scale(1)';
            }, 10);
        } else {
            card.style.opacity = '0';
            card.style.transform = 'scale(0.8)';
            setTimeout(() => {
                card.style.display = 'none';
            }, 300);
        }
    });
    
    pageBtns.forEach(btn => {
        btn.classList.remove('active-page');

        if (parseInt(btn.textContent, 10) === safePage) {
            btn.classList.add('active-page');
        }
    });

    currentPage = safePage;

    try {
        sessionStorage.setItem(PAGE_STORAGE_KEY, String(currentPage));
    } catch (error) {
        console.warn('Could not save current page:', error);
    }

    if (updateUrl) {
        updateUrlPage(currentPage, pushState);
    }

    if (scrollToGrid) {
        const blogGrid = document.querySelector('.blog-grid');

        if (blogGrid) {
            blogGrid.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }

    if (restoreScroll) {
        const savedScrollY = getSavedScrollY();

        if (savedScrollY !== null) {
            setTimeout(() => {
                window.scrollTo({
                    top: savedScrollY,
                    behavior: 'auto'
                });
            }, 80);
        }
    }
}

// Page button clicks
pageBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        const pageNum = parseInt(btn.textContent, 10);

        if (!isNaN(pageNum) && pageNum >= 1 && pageNum <= maxPage) {
            showPage(pageNum, {
                updateUrl: true,
                pushState: true,
                scrollToGrid: true
            });
        }
    });
});

// Previous button
if (prevBtn) {
    prevBtn.addEventListener('click', () => {
        if (currentPage > 1) {
            showPage(currentPage - 1, {
                updateUrl: true,
                pushState: true,
                scrollToGrid: true
            });
        }
    });
}

// Next button
if (nextBtn) {
    nextBtn.addEventListener('click', () => {
        if (currentPage < maxPage) {
            showPage(currentPage + 1, {
                updateUrl: true,
                pushState: true,
                scrollToGrid: true
            });
        }
    });
}

// Save current blog page before opening any blog post
document.querySelectorAll('.blog-card a[href^="blog-post"], .small-card a[href^="blog-post"]').forEach(link => {
    link.addEventListener('click', () => {
        saveBlogListState();
    });
});

// Save state when leaving page
window.addEventListener('pagehide', saveBlogListState);
window.addEventListener('beforeunload', saveBlogListState);

// Browser back/forward inside blog page query states
window.addEventListener('popstate', () => {
    const pageFromUrl = getPageFromUrl() || 1;

    showPage(pageFromUrl, {
        updateUrl: false,
        scrollToGrid: true
    });
});

// Newsletter subscription
const subscribeBtn = document.getElementById('subscribeBtn');
const newsletterEmail = document.getElementById('newsletterEmail');

if (subscribeBtn) {
    subscribeBtn.addEventListener('click', () => {
        const email = newsletterEmail.value.trim();
        
        if (!email) {
            alert('Please enter your email address.');
            return;
        }
        
        if (!email.includes('@') || !email.includes('.')) {
            alert('Please enter a valid email address.');
            return;
        }
        
        alert(`Thank you for subscribing! We'll send updates to ${email}`);
        newsletterEmail.value = '';
        
        if (typeof gtag !== 'undefined') {
            gtag('event', 'subscribe', {
                event_category: 'engagement',
                event_label: 'Newsletter subscription'
            });
        }
    });
}

// Initialize correct page
const initialPage = getInitialPage();

showPage(initialPage, {
    updateUrl: true,
    pushState: false,
    restoreScroll: shouldRestoreSavedState()
});

// Add animation on scroll
const observerOptions = {
    threshold: 0.1,
    rootMargin: '0px 0px -50px 0px'
};

const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            entry.target.style.opacity = '1';
            entry.target.style.transform = 'translateY(0)';
        }
    });
}, observerOptions);

// Observe blog cards
blogCards.forEach(card => {
    card.style.opacity = '0';
    card.style.transform = 'translateY(30px)';
    card.style.transition = 'opacity 0.5s ease, transform 0.5s ease';
    observer.observe(card);
});

// Observe small cards
const smallCards = document.querySelectorAll('.small-card');

smallCards.forEach(card => {
    card.style.opacity = '0';
    card.style.transform = 'translateY(20px)';
    card.style.transition = 'opacity 0.5s ease, transform 0.5s ease';
    observer.observe(card);
});

// Update total posts count in console
console.log(`Total blog posts: ${totalPosts}`);
console.log(`Total pages: ${maxPage}`);

// Add keyboard navigation for pagination
document.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' && currentPage > 1) {
        showPage(currentPage - 1, {
            updateUrl: true,
            pushState: true,
            scrollToGrid: true
        });
    }

    if (e.key === 'ArrowRight' && currentPage < maxPage) {
        showPage(currentPage + 1, {
            updateUrl: true,
            pushState: true,
            scrollToGrid: true
        });
    }
});

// Track page view for analytics
if (typeof gtag !== 'undefined') {
    gtag('event', 'page_view', {
        page_title: 'Blog - BG Remover',
        page_location: window.location.href
    });
}

// Add current year to footer
const footerYear = document.querySelector('.footer-bottom p');

if (footerYear) {
    const year = new Date().getFullYear();
    footerYear.innerHTML = footerYear.innerHTML.replace('2026', year);
}