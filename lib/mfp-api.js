const request = require("request");
const Parser = require("rss-parser");

class mfpApi {

	constructor() {
		this.rssFeedUri = "http://musicforprogramming.net/rss.php";
		this.rssParser = new Parser();
	}

	/**
	 * Fetches and parses the RSS feed from musicforprogramming.net
	 * @param {function} callback(bool error, array tracks)
	 * @return {void}
	 */
	fetchTracks(callback) {

		this.rssParser.parseURL(this.rssFeedUri, (err, parsed) => {
			if (err) {
				callback(true, []);
				return false;
			}

			callback(false, parsed.items);

		});

	}

	/**
	 * Fetches and parses info for a specified track from musicforprogramming.net
	 * @param {string} url - The URL of the track to fetch
	 * @param {function} callback(bool error, string trackList)
	 * @return {void}
	 */
	fetchTrackList(url, callback) {
		request(url, (err, res, body) => {
			if (err || res.statusCode !== 200) {
				callback(true);
				return false;
			}

			const tracklistMatch = body.match(/tracklist:\"(.*?)\"/);

			if (!tracklistMatch || !tracklistMatch[1]) {
				callback(true);
				return false;
			}

			const tracklistContent = tracklistMatch[1];

			let tracks = tracklistContent.split("\\u003Cbr\\u003E")
				.map(track => {
					return track
						.replace(/\\t/g, '')
						.replace(/\\n/g, '')
						.replace(/\\r/g, '')
						.replace(/^\s+|\s+$/g, '')
						.replace(/\\"/g, '"')    
						.trim();
				})
				.filter(track => track.length > 0);

			if (tracks) {
				callback(false, tracks);
				return true;
			}

			callback(true);
			return false;
		});
	}
}

module.exports = mfpApi;
