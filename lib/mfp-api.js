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

			let tracList

			const sapperMatch = body.match(/__SAPPER__={.*?};/s);

			if (sapperMatch && sapperMatch[0]) {
				const trackListMatching = sapperMatch[0].match(/tracklist:\".*?\"/);

				tracList = trackListMatching[0]
					.replace(/tracklist:\"/g, '')
					.replace('\"', '')
					.replace(/\\t/g, '')
					.replace(/\\u003Cbr\\u003E/g, '')
					.split(/\\n/g);
			}


			if (tracList) {
				callback(false, tracList);
				return true;
			}

			callback(true);
			return false;
		});
	}
}

module.exports = mfpApi;
