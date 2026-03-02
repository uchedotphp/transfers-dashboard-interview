import type {
	Transfer,
	TransferApiRow,
	TransferStatus,
	TransferStatusFilter,
	SortDirection,
	SortField,
} from '~/types/transfer';

const STATUS_OPTIONS: TransferStatusFilter[] = [
	'all',
	'pending',
	'processing',
	'completed',
	'failed',
	'flagged',
];

const STATUS_CARDS: { key: TransferStatus; label: string }[] = [
	{ key: 'pending', label: 'Pending' },
	{ key: 'processing', label: 'Processing' },
	{ key: 'completed', label: 'Completed' },
	{ key: 'failed', label: 'Failed' },
	{ key: 'flagged', label: 'Flagged' },
];

const normalizeTransfer = (row: TransferApiRow): Transfer => {
	const searchIndex = [
		row.transaction_id,
		row.sender_name,
		row.receiver_name,
		row.source_country,
		row.destination_country,
		row.corridor,
		row.sender_bank,
		row.receiver_bank,
		row.channel,
	]
		.join(' ')
		.toLowerCase();

	return {
		id: row.id,
		transactionId: row.transaction_id,
		senderName: row.sender_name,
		receiverName: row.receiver_name,
		sourceCountry: row.source_country,
		destinationCountry: row.destination_country,
		corridor: row.corridor,
		sourceAmount: row.source_amount,
		sourceCurrency: row.source_currency,
		destinationAmount: row.destination_amount,
		destinationCurrency: row.destination_currency,
		feeAmount: row.fee_amount,
		status: row.status,
		channel: row.channel,
		riskScore: row.risk_score,
		createdAt: row.created_at,
		updatedAt: row.updated_at,
		failureReason: row.failure_reason,
		note: row.note,
		senderBank: row.sender_bank,
		receiverBank: row.receiver_bank,
		createdAtMs: new Date(row.created_at).getTime(),
		searchIndex,
	};
};

const PER_PAGE_OPTIONS = [10, 25, 50];
const DEFAULT_PER_PAGE = 25;
const DEFAULT_SORT_FIELD: SortField = 'createdAt';
const DEFAULT_SORT_DIRECTION: SortDirection = 'desc';
const VALID_SORT_DIRECTIONS: SortDirection[] = ['asc', 'desc'];
const VALID_SORT_FIELDS: SortField[] = ['createdAt', 'sourceAmount', 'riskScore'];

const parseStatus = (value: string): TransferStatusFilter => {
	if (typeof value === 'string' && STATUS_OPTIONS.includes(value as TransferStatusFilter)) {
		return value as TransferStatusFilter;
	}
	return 'all';
}

const parsePerPage = (value: string): number => {
	const parsed = Number(value);
	return PER_PAGE_OPTIONS.includes(parsed) ? parsed : DEFAULT_PER_PAGE;
}

const parsePage = (value: string, fallback: number, min = 1, max: number = Infinity): number => {
	const parsed = Number(value);
	if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
		return fallback
	}
	return Math.floor(parsed);
}

const parseSortField = (value: string): SortField => {
	if (typeof value === 'string' && VALID_SORT_FIELDS.includes(value as SortField)) {
		return value as SortField;
	}
	return DEFAULT_SORT_FIELD;
}

const parseSortDirection = (value: string): SortDirection => {
	if (typeof value === 'string' && VALID_SORT_DIRECTIONS.includes(value as SortDirection)) {
		return value as SortDirection;
	}
	return DEFAULT_SORT_DIRECTION;
}


export const useTransfersDashboard = (rows: TransferApiRow[]) => {
	const route = useRoute();
	const router = useRouter();

	const sortTransfers = (transfers: Transfer[], field: SortField, direction: SortDirection) => {
		return [...transfers].sort((a, b) => {
			if (field === 'createdAt') {
				return direction === 'asc' ? a.createdAtMs - b.createdAtMs : b.createdAtMs - a.createdAtMs;
			}
			if (field === 'sourceAmount') {
				return direction === 'asc' ? a.sourceAmount - b.sourceAmount : b.sourceAmount - a.sourceAmount;
			}
			if (field === 'riskScore') {
				return direction === 'asc' ? a.riskScore - b.riskScore : b.riskScore - a.riskScore;
			}
			return 0;
		});
	}

	const toggleSort = (field: SortField) => {
		if (sortField.value === field) {
			sortDirection.value = sortDirection.value === 'asc' ? 'desc' : 'asc';
		} else {
			sortField.value = field;
			sortDirection.value = 'asc';
		}
	}

	const transfers = ref<Transfer[]>(rows.map(normalizeTransfer));
	const searchTerm = ref(typeof route.query.search === 'string' ? route.query.search : '');
	const selectedStatus = ref<TransferStatusFilter>(parseStatus(route.query.status as string));
	const perPage = ref(parsePerPage(route.query.perPage as string));
	const currentPage = ref(parsePage(route.query.page as string, 1));
	const selectedTransfer = ref<Transfer | null>(null);

	const normalizedSearchTerm = computed(() => searchTerm.value.trim().toLowerCase());

	const sortField = ref(parseSortField(route.query.sortField as string));
	const sortDirection = ref(parseSortDirection(route.query.sortDirection as string));

	const searchMatchedTransfers = computed(() => {
		if (!normalizedSearchTerm.value) {
			return transfers.value;
		}

		return transfers.value.filter((item) => item.searchIndex.includes(normalizedSearchTerm.value));
	});

	const filteredTransfers = computed(() => {
		const source =
			selectedStatus.value === 'all'
				? searchMatchedTransfers.value
				: searchMatchedTransfers.value.filter((item) => item.status === selectedStatus.value);

		return sortTransfers(source, sortField.value, sortDirection.value);
	});

	const statusCounts = computed(() => {
		const counts: Record<TransferStatus, number> = {
			pending: 0,
			processing: 0,
			completed: 0,
			failed: 0,
			flagged: 0,
		};

		for (const transfer of searchMatchedTransfers.value) {
			counts[transfer.status] += 1;
		}

		return counts;
	});

	const totalPages = computed(() =>
		Math.max(1, Math.ceil(filteredTransfers.value.length / perPage.value)),
	);

	const paginatedTransfers = computed(() => {
		const start = (currentPage.value - 1) * perPage.value;
		return filteredTransfers.value.slice(start, start + perPage.value);
	});

	const buildQuery = () => {
		const query: Record<string, string> = {};

		if (searchTerm.value) {
			query.search = searchTerm.value;
		}
		if (selectedStatus.value !== 'all') {
			query.status = selectedStatus.value;
		}
		if (perPage.value !== DEFAULT_PER_PAGE) {
			query.perPage = String(perPage.value);
		}
		if (currentPage.value !== 1) {
			query.page = String(currentPage.value);
		}
		if (sortField.value !== DEFAULT_SORT_FIELD) {
			query.sortField = sortField.value;
		}
		if (sortDirection.value !== DEFAULT_SORT_DIRECTION) {
			query.sortDirection = sortDirection.value;
		}
		return query;
	}


	watch([searchTerm, selectedStatus, perPage], () => {
		currentPage.value = 1;
	});

	watch(totalPages, (value) => {
		if (currentPage.value > value) {
			currentPage.value = value;
		}
	});

	watch([searchTerm, selectedStatus, perPage, currentPage, sortField, sortDirection], () => {
		router.replace({ query: buildQuery() })
	})

	const openDetails = (transfer: Transfer) => {
		selectedTransfer.value = transfer;
	};

	const closeDetails = () => {
		selectedTransfer.value = null;
	};

	return {
		closeDetails,
		currentPage,
		filteredTransfers,
		openDetails,
		paginatedTransfers,
		perPage,
		searchTerm,
		selectedStatus,
		selectedTransfer,
		statusCards: STATUS_CARDS,
		statusCounts,
		statusOptions: STATUS_OPTIONS,
		totalPages,
		sortDirection,
		sortField,
		toggleSort
	};
};
