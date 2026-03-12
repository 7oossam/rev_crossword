// script.js

// --- GAME DATA ---
const GRID_SIZE = 5;

// The target solution on the 5x5 grid (row, col) - 0 indexed
// We want:
// ب ي ت (House) - Horizontal, R-to-L
// م ا ء (Water) - Horizontal, R-to-L
// ب ا ب (Door) - Vertical, T-to-B
//
// In RTL grid, Col 0 is rightmost, Col 4 is leftmost.
//
// Word 1 (House): ب ي ت
// R1, C0 = ب
// R1, C1 = ي
// R1, C2 = ت
//
// Word 2 (Door, vertical starting from 'ب'): ب ا ب
// R1, C0 = ب (shared)
// R2, C0 = ا
// R3, C0 = ب
//
// Word 3 (Water, intersecting at 'ا' at C0, but Wait - if Water is م ا ء and it intersects at C0,
// "م ا ء" where 'ا' is at C0 means 'م' must be at C(-1) which is invalid.
// Let's shift the whole thing left (higher column index).
//
// Let's place Door (ب ا ب) at C2.
// R1, C2 = ب
// R2, C2 = ا
// R3, C2 = ب
//
// Word 1 (House, ب ي ت) starting at 'ب' (R1, C2):
// R1, C2 = ب
// R1, C3 = ي
// R1, C4 = ت
//
// Word 3 (Water, م ا ء) intersecting at 'ا' (R2, C2):
// R2, C1 = م  (Right of 'ا' in RTL is lower index)
// R2, C2 = ا  (Shared)
// R2, C3 = ء  (Left of 'ا' in RTL is higher index)
//
// Verify "Water": (R2,C1)=م, (R2,C2)=ا, (R2,C3)=ء. Reads RTL: م -> ا -> ء. Perfect.
// Verify "House": (R1,C2)=ب, (R1,C3)=ي, (R1,C4)=ت. Reads RTL: ب -> ي -> ت. Perfect.
// Verify "Door": (R1,C2)=ب, (R2,C2)=ا, (R3,C2)=ب. Reads T-B: ب -> ا -> ب. Perfect.
//
// Target Cells:
const targetCells = [
    { r: 1, c: 2, char: 'ب' },
    { r: 1, c: 3, char: 'ي' },
    { r: 1, c: 4, char: 'ت' },
    { r: 2, c: 1, char: 'م' },
    { r: 2, c: 2, char: 'ا' },
    { r: 2, c: 3, char: 'ء' },
    { r: 3, c: 2, char: 'ب' }
];

// Let's break this into two polyomino pieces.
// Piece 1:
// (R1,C2)=ب, (R1,C3)=ي, (R1,C4)=ت, (R2,C2)=ا
// It's an L-tetromino.
// Bounding Box: Rows R1-R2, Cols C2-C4. (Height 2, Width 3)
// Blocks (origin 0,0 at R1,C2): (0,0)=ب, (0,1)=ي, (0,2)=ت, (1,0)=ا
// Note: In RTL logic, c=0 is the right side of the piece.
//
// Piece 2:
// (R2,C1)=م, (R2,C3)=ء, (R3,C2)=ب
// Bounding Box: Rows R2-R3, Cols C1-C3. (Height 2, Width 3)
// R2 is local r=0. C1 is local c=0.
// Blocks: (R2,C1) -> (0,0)=م
// (R2,C3) -> (0,2)=ء
// (R3,C2) -> (1,1)=ب

let piecesData = [
    {
        id: 'piece-1',
        blocks: [
            { r: 0, c: 0, char: 'ب' },
            { r: 0, c: 1, char: 'ي' },
            { r: 0, c: 2, char: 'ت' },
            { r: 1, c: 0, char: 'ا' }
        ],
        width: 3,
        height: 2,
        placedOnBoard: false,
        boardR: -1,
        boardC: -1
    },
    {
        id: 'piece-2',
        blocks: [
            { r: 0, c: 0, char: 'م' },
            { r: 0, c: 2, char: 'ء' },
            { r: 1, c: 1, char: 'ب' }
        ],
        width: 3,
        height: 2,
        placedOnBoard: false,
        boardR: -1,
        boardC: -1
    }
];

// --- STATE ---
let selectedPieceId = null;
const CELL_SIZE = 60; // Must match CSS --cell-size
const GAP_SIZE = 2;   // Must match CSS --gap-size
const CELL_TOTAL = CELL_SIZE + GAP_SIZE;

// --- DOM ELEMENTS ---
const boardEl = document.getElementById('game-board');
const dockEl = document.getElementById('pieces-dock');
const rotateBtn = document.getElementById('rotate-btn');
const flipBtn = document.getElementById('flip-btn');
const checkBtn = document.getElementById('check-btn');

// --- INITIALIZATION ---
function initGame() {
    createBoard();
    renderPieces();
    setupEventListeners();
}

function createBoard() {
    boardEl.innerHTML = '';
    for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
            const cell = document.createElement('div');
            cell.className = 'cell';
            cell.dataset.r = r;
            cell.dataset.c = c;

            // Check if it's a target cell
            const isTarget = targetCells.some(tc => tc.r === r && tc.c === c);
            if (isTarget) {
                cell.classList.add('target');
            }

            boardEl.appendChild(cell);
        }
    }
}

function renderPieces() {
    dockEl.innerHTML = '';
    // Remove any pieces currently appended to the board
    document.querySelectorAll('.piece').forEach(p => p.remove());

    piecesData.forEach(piece => {
        const pieceEl = document.createElement('div');
        pieceEl.className = 'piece';
        pieceEl.id = piece.id;

        // Calculate dimensions
        pieceEl.style.width = `${piece.width * CELL_SIZE + (piece.width - 1) * GAP_SIZE}px`;
        pieceEl.style.height = `${piece.height * CELL_SIZE + (piece.height - 1) * GAP_SIZE}px`;

        if (piece.id === selectedPieceId) {
            pieceEl.classList.add('selected');
        }

        piece.blocks.forEach(block => {
            const blockEl = document.createElement('div');
            blockEl.className = 'piece-block';

            // RTL positioning: use `right` instead of `left`
            blockEl.style.right = `${block.c * CELL_TOTAL}px`;
            blockEl.style.top = `${block.r * CELL_TOTAL}px`;

            blockEl.innerText = block.char;
            pieceEl.appendChild(blockEl);
        });

        if (piece.placedOnBoard) {
            pieceEl.style.position = 'absolute';
            // RTL positioning: position relative to the right side of the board
            pieceEl.style.right = `${piece.boardC * CELL_TOTAL}px`;
            pieceEl.style.top = `${piece.boardR * CELL_TOTAL}px`;
            boardEl.appendChild(pieceEl);
        } else {
            pieceEl.style.position = 'relative';
            pieceEl.style.right = '0';
            pieceEl.style.top = '0';
            dockEl.appendChild(pieceEl);
        }

        // Click to select
        pieceEl.addEventListener('mousedown', (e) => selectPiece(piece.id, e));
    });
}

// --- INTERACTION ---
let isDragging = false;
let startX, startY; // X tracks RIGHT distance, Y tracks TOP distance
let initialMouseX, initialMouseY;

function selectPiece(id, e) {
    selectedPieceId = id;
    renderPieces(); // Update selection visuals

    // Start drag
    isDragging = true;
    const pieceEl = document.getElementById(id);
    const piece = piecesData.find(p => p.id === id);

    if (!piece.placedOnBoard) {
        piece.placedOnBoard = true;
        const boardRect = boardEl.getBoundingClientRect();

        // Calculate boardC from right edge (e.clientX is left-based)
        const mouseRight = window.innerWidth - e.clientX;
        const boardRight = window.innerWidth - boardRect.right;

        piece.boardC = Math.floor((boardRect.right - e.clientX) / CELL_TOTAL);
        piece.boardR = Math.floor((e.clientY - boardRect.top) / CELL_TOTAL);

        // Clamp roughly
        piece.boardC = Math.max(0, Math.min(GRID_SIZE - piece.width, piece.boardC));
        piece.boardR = Math.max(0, Math.min(GRID_SIZE - piece.height, piece.boardR));

        renderPieces();
    }

    startX = piece.boardC * CELL_TOTAL; // Current right pos
    startY = piece.boardR * CELL_TOTAL; // Current top pos
    initialMouseX = e.clientX;
    initialMouseY = e.clientY;

    document.addEventListener('mousemove', onDrag);
    document.addEventListener('mouseup', stopDrag);

    e.preventDefault();
}

function onDrag(e) {
    if (!isDragging || !selectedPieceId) return;

    // dx is positive when moving right, negative when moving left
    const dx = e.clientX - initialMouseX;
    const dy = e.clientY - initialMouseY;

    // In RTL, moving left (negative dx) increases the 'right' distance (positive change)
    const newRight = startX - dx;
    const newTop = startY + dy;

    const pieceEl = document.getElementById(selectedPieceId);
    pieceEl.style.right = `${newRight}px`;
    pieceEl.style.top = `${newTop}px`;
}

function stopDrag(e) {
    if (!isDragging) return;
    isDragging = false;
    document.removeEventListener('mousemove', onDrag);
    document.removeEventListener('mouseup', stopDrag);

    const piece = piecesData.find(p => p.id === selectedPieceId);
    const pieceEl = document.getElementById(selectedPieceId);

    const boardRect = boardEl.getBoundingClientRect();
    const pieceRect = pieceEl.getBoundingClientRect();

    // Relative position from the right side
    const relRight = boardRect.right - pieceRect.right;
    const relTop = pieceRect.top - boardRect.top;

    let newC = Math.round(relRight / CELL_TOTAL);
    let newR = Math.round(relTop / CELL_TOTAL);

    if (newC < 0 || newC + piece.width > GRID_SIZE ||
        newR < 0 || newR + piece.height > GRID_SIZE) {
        // Return to dock
        piece.placedOnBoard = false;
        piece.boardC = -1;
        piece.boardR = -1;
    } else {
        piece.boardC = newC;
        piece.boardR = newR;
    }

    renderPieces();
}

// --- TRANSFORMATIONS ---
function rotatePiece() {
    if (!selectedPieceId) return;
    const piece = piecesData.find(p => p.id === selectedPieceId);

    const newWidth = piece.height;
    const newHeight = piece.width;

    piece.blocks = piece.blocks.map(b => ({
        r: b.c,
        c: piece.height - 1 - b.r,
        char: b.char
    }));

    piece.width = newWidth;
    piece.height = newHeight;

    if (piece.placedOnBoard) {
        if (piece.boardC + piece.width > GRID_SIZE) piece.boardC = GRID_SIZE - piece.width;
        if (piece.boardR + piece.height > GRID_SIZE) piece.boardR = GRID_SIZE - piece.height;
    }

    renderPieces();
}

function flipPiece() {
    if (!selectedPieceId) return;
    const piece = piecesData.find(p => p.id === selectedPieceId);

    // Horizontal flip
    piece.blocks = piece.blocks.map(b => ({
        r: b.r,
        c: piece.width - 1 - b.c,
        char: b.char
    }));

    renderPieces();
}

// --- VALIDATION ---
function checkSolution() {
    const allPlaced = piecesData.every(p => p.placedOnBoard);
    if (!allPlaced) {
        alert("يرجى وضع جميع القطع على الشبكة أولاً.");
        return;
    }

    let currentBoard = Array(GRID_SIZE).fill(null).map(() => Array(GRID_SIZE).fill(''));
    let overlap = false;

    piecesData.forEach(piece => {
        piece.blocks.forEach(block => {
            const r = piece.boardR + block.r;
            const c = piece.boardC + block.c; // c is correct because we are in RTL logical mode

            if (currentBoard[r][c] !== '') {
                if (currentBoard[r][c] !== block.char) {
                    overlap = true;
                }
            } else {
                currentBoard[r][c] = block.char;
            }
        });
    });

    if (overlap) {
        alert("القطع تتداخل بحروف غير متطابقة. حاول مرة أخرى.");
        return;
    }

    let isCorrect = true;
    targetCells.forEach(tc => {
        if (currentBoard[tc.r][tc.c] !== tc.char) {
            isCorrect = false;
        }
    });

    let extraChars = 0;
    for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
            if (currentBoard[r][c] !== '') {
                const isTarget = targetCells.some(tc => tc.r === r && tc.c === c);
                if (!isTarget) extraChars++;
            }
        }
    }

    if (isCorrect && extraChars === 0) {
        const overlay = document.getElementById('message-overlay');
        const text = document.getElementById('message-text');
        text.innerText = "مبروك! لقد حللت اللغز!";
        overlay.classList.remove('hidden');
    } else {
        alert("الحل غير صحيح. تأكد من مطابقة الحروف في الأماكن المظللة.");
    }
}

// --- EVENTS ---
function setupEventListeners() {
    rotateBtn.addEventListener('click', rotatePiece);
    flipBtn.addEventListener('click', flipPiece);
    checkBtn.addEventListener('click', checkSolution);

    document.getElementById('play-again-btn').addEventListener('click', () => {
        document.getElementById('message-overlay').classList.add('hidden');
        piecesData = [
            {
                id: 'piece-1',
                blocks: [
                    { r: 0, c: 0, char: 'ب' },
                    { r: 0, c: 1, char: 'ي' },
                    { r: 0, c: 2, char: 'ت' },
                    { r: 1, c: 0, char: 'ا' }
                ],
                width: 3, height: 2, placedOnBoard: false, boardR: -1, boardC: -1
            },
            {
                id: 'piece-2',
                blocks: [
                    { r: 0, c: 0, char: 'م' },
                    { r: 0, c: 2, char: 'ء' },
                    { r: 1, c: 1, char: 'ب' }
                ],
                width: 3, height: 2, placedOnBoard: false, boardR: -1, boardC: -1
            }
        ];
        selectedPieceId = null;
        renderPieces();
    });

    document.addEventListener('mousedown', (e) => {
        if (!e.target.closest('.piece') && !e.target.closest('.controls-container')) {
            selectedPieceId = null;
            renderPieces();
        }
    });
}

initGame();
