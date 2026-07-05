// ============================================
// BLOG POST PAGE 4 - COMPLETE JAVASCRIPT
// New Features: Faster, Smarter & More Powerful
// ============================================

document.addEventListener('DOMContentLoaded', function() {
  
  // ========== 1. SMOOTH SCROLL FOR TABLE OF CONTENTS ==========
  const tocLinks = document.querySelectorAll('.table-of-contents a');
  
  tocLinks.forEach(link => {
    link.addEventListener('click', function(e) {
      e.preventDefault();
      
      const targetId = this.getAttribute('href');
      const targetElement = document.querySelector(targetId);
      
      if (targetElement) {
        targetElement.scrollIntoView({
          behavior: 'smooth',
          block: 'start'
        });
        
        // Update URL without page reload
        history.pushState(null, null, targetId);
      }
    });
  });
  
  // ========== 2. ACTIVE LINK HIGHLIGHTING ON SCROLL ==========
  const sections = document.querySelectorAll('.post-section');
  const navLinks = document.querySelectorAll('.table-of-contents a');
  
  function updateActiveLink() {
    let current = '';
    const scrollPosition = window.scrollY + 150;
    
    sections.forEach(section => {
      const sectionTop = section.offsetTop;
      const sectionBottom = sectionTop + section.offsetHeight;
      
      if (scrollPosition >= sectionTop && scrollPosition < sectionBottom) {
        current = '#' + section.getAttribute('id');
      }
    });
    
    navLinks.forEach(link => {
      link.classList.remove('active');
      if (link.getAttribute('href') === current) {
        link.classList.add('active');
      }
    });
  }
  
  window.addEventListener('scroll', updateActiveLink);
  window.addEventListener('load', updateActiveLink);
  
  // ========== 3. COMMENT REPLY FUNCTIONALITY ==========
  const replyBtns = document.querySelectorAll('.reply-btn');
  
  replyBtns.forEach(btn => {
    btn.addEventListener('click', function() {
      const commentAuthor = this.closest('.comment')?.querySelector('h4')?.textContent || 'User';
      const commentBox = document.querySelector('.comment-form textarea');
      
      if (commentBox) {
        commentBox.value = `@${commentAuthor} replied: `;
        commentBox.focus();
      } else {
        alert('Reply feature coming soon!');
      }
    });
  });
  
  // ========== 4. COMMENT FORM SUBMIT ==========
  const commentSubmitBtn = document.querySelector('.comment-form button');
  const commentTextarea = document.querySelector('.comment-form textarea');
  
  if (commentSubmitBtn && commentTextarea) {
    commentSubmitBtn.addEventListener('click', function() {
      const comment = commentTextarea.value.trim();
      
      if (!comment) {
        alert('Please write a comment before posting.');
        return;
      }
      
      // Add comment to the list (demo)
      const commentsSection = document.querySelector('.comments-section');
      const newComment = document.createElement('div');
      newComment.className = 'comment';
      newComment.innerHTML = `
        <img src="https://i.pravatar.cc/50?img=${Math.floor(Math.random() * 70)}" alt="User" width="50" height="50">
        <div>
          <h4>Guest User</h4>
          <span>Just now</span>
          <p>${escapeHtml(comment)}</p>
          <button class="reply-btn">Reply</button>
        </div>
      `;
      
      const commentForm = document.querySelector('.comment-form');
      if (commentsSection && commentForm) {
        commentsSection.insertBefore(newComment, commentForm);
        commentTextarea.value = '';
        alert('Thank you for your comment!');
        
        const newReplyBtn = newComment.querySelector('.reply-btn');
        newReplyBtn.addEventListener('click', function() {
          const commentBox = document.querySelector('.comment-form textarea');
          if (commentBox) {
            commentBox.value = `@Guest User: `;
            commentBox.focus();
          }
        });
      }
    });
  }
  
  // ========== 5. SEARCH FUNCTIONALITY ==========
  const searchInput = document.querySelector('.search-box input');
  
  if (searchInput) {
    searchInput.addEventListener('keypress', function(e) {
      if (e.key === 'Enter') {
        const searchTerm = this.value.trim();
        if (searchTerm) {
          alert(`Searching for "${searchTerm}"...`);
        } else {
          alert('Please enter a search term.');
        }
      }
    });
  }
  
  // ========== 6. NEWSLETTER SUBSCRIPTION ==========
  const subscribeBtn = document.querySelector('.newsletter-widget button');
  const newsletterEmail = document.querySelector('.newsletter-widget input');
  
  if (subscribeBtn && newsletterEmail) {
    subscribeBtn.addEventListener('click', function() {
      const email = newsletterEmail.value.trim();
      
      if (!email) {
        alert('Please enter your email address.');
        return;
      }
      
      if (!email.includes('@') || !email.includes('.')) {
        alert('Please enter a valid email address.');
        return;
      }
      
      alert(`Thank you for subscribing! Updates will be sent to ${email}`);
      newsletterEmail.value = '';
    });
  }
  
  // ========== 7. SOCIAL SHARE FUNCTIONALITY ==========
  const currentUrl = encodeURIComponent(window.location.href);
  const title = encodeURIComponent(document.title);
  
  const shareFacebook = document.getElementById('shareFacebook');
  const shareTwitter = document.getElementById('shareTwitter');
  const shareLinkedin = document.getElementById('shareLinkedin');
  const shareCopy = document.getElementById('shareCopy');
  
  if (shareFacebook) {
    shareFacebook.addEventListener('click', (e) => {
      e.preventDefault();
      window.open(`https://www.facebook.com/sharer/sharer.php?u=${currentUrl}`, '_blank', 'width=600,height=400');
    });
  }
  
  if (shareTwitter) {
    shareTwitter.addEventListener('click', (e) => {
      e.preventDefault();
      window.open(`https://twitter.com/intent/tweet?text=${title}&url=${currentUrl}`, '_blank', 'width=600,height=400');
    });
  }
  
  if (shareLinkedin) {
    shareLinkedin.addEventListener('click', (e) => {
      e.preventDefault();
      window.open(`https://www.linkedin.com/sharing/share-offsite/?url=${currentUrl}`, '_blank', 'width=600,height=400');
    });
  }
  
  if (shareCopy) {
    shareCopy.addEventListener('click', (e) => {
      e.preventDefault();
      navigator.clipboard.writeText(window.location.href);
      alert('Link copied to clipboard!');
    });
  }
  
  // ========== 8. BACK TO TOP BUTTON ==========
  const backToTop = document.querySelector('.back-to-top');
  
  if (backToTop) {
    window.addEventListener('scroll', () => {
      if (window.scrollY > 500) {
        backToTop.classList.add('show');
      } else {
        backToTop.classList.remove('show');
      }
    });
    
    backToTop.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }
  
  // ========== 9. ADD CURRENT YEAR TO FOOTER ==========
  const footerYear = document.querySelector('.footer-bottom p');
  if (footerYear) {
    const year = new Date().getFullYear();
    footerYear.innerHTML = footerYear.innerHTML.replace('2026', year);
  }
  
  // ========== 10. IMAGE LOADING ANIMATION ==========
  const images = document.querySelectorAll('img');
  images.forEach(img => {
    img.addEventListener('load', function() {
      this.style.opacity = '1';
    });
    if (img.complete) {
      img.style.opacity = '1';
    } else {
      img.style.opacity = '0';
      img.style.transition = 'opacity 0.3s ease';
    }
  });
  
  // ========== 11. TABLE OF CONTENTS TOGGLE (Mobile) ==========
  const toc = document.querySelector('.table-of-contents');
  if (toc && !document.querySelector('.toc-toggle')) {
    const toggleBtn = document.createElement('button');
    toggleBtn.className = 'toc-toggle';
    toggleBtn.innerHTML = '<i class="fa-solid fa-list-ul"></i> Table of Contents';
    toggleBtn.setAttribute('aria-label', 'Toggle table of contents');
    toggleBtn.style.cssText = `
      display: none;
      width: 100%;
      padding: 12px;
      background: #4f46ff;
      color: white;
      border: none;
      border-radius: 12px;
      font-weight: 600;
      cursor: pointer;
      margin-bottom: 15px;
    `;
    
    toc.parentNode.insertBefore(toggleBtn, toc);
    
    const mediaQuery = window.matchMedia('(max-width: 768px)');
    const handleMobileView = (e) => {
      if (e.matches) {
        toggleBtn.style.display = 'block';
        toc.style.display = 'none';
      } else {
        toggleBtn.style.display = 'none';
        toc.style.display = 'block';
      }
    };
    
    mediaQuery.addListener(handleMobileView);
    handleMobileView(mediaQuery);
    
    toggleBtn.addEventListener('click', () => {
      if (toc.style.display === 'none') {
        toc.style.display = 'block';
        toggleBtn.classList.add('active');
      } else {
        toc.style.display = 'none';
        toggleBtn.classList.remove('active');
      }
    });
  }
  
  // ========== 12. KEYBOARD SHORTCUTS ==========
  document.addEventListener('keydown', (e) => {
    // '?' key for help
    if (e.key === '?' && e.shiftKey) {
      alert('Keyboard Shortcuts:\n\n→ T: Go to Table of Contents\n→ Home: Back to Top\n→ /: Focus Search');
    }
    
    // 'T' key to focus table of contents
    if (e.key === 't' || e.key === 'T') {
      const tocElement = document.querySelector('.table-of-contents');
      if (tocElement) {
        tocElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
    
    // '/' key to focus search
    if (e.key === '/') {
      e.preventDefault();
      const searchBox = document.querySelector('.search-box input');
      if (searchBox) {
        searchBox.focus();
      }
    }
  });
  
  // ========== 13. ESCAPE HTML HELPER FUNCTION ==========
  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
  
  // ========== 14. TRACK PAGE VIEW ==========
  console.log(`📄 Blog post loaded: ${document.title}`);
  console.log(`🔍 SEO optimized | Interactive features enabled | Share buttons ready`);
  
  // ========== 15. READING TIME CALCULATOR ==========
  const postContent = document.querySelector('.post-content');
  const readingTimeSpan = document.querySelector('.post-meta span:nth-child(2)');
  
  if (postContent && readingTimeSpan) {
    const text = postContent.innerText;
    const wordsPerMinute = 200;
    const wordCount = text.split(/\s+/).length;
    const readingTime = Math.ceil(wordCount / wordsPerMinute);
    
    const currentTime = readingTimeSpan.innerText;
    if (!currentTime.includes(`${readingTime} min`)) {
      readingTimeSpan.innerHTML = `<i class="fa-regular fa-clock" aria-hidden="true"></i> ${readingTime} min read`;
    }
  }
  
});